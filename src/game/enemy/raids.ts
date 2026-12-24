import { distanceToBuilding, middleOf } from '../buildings/building';
import { createAtExit } from '../buildings/exit';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { redStartOf } from '../map/map-data';
import type { MissionState } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import { type EdgeGroup, enterFromEdge, type MapEdge } from '../story/reinforcements';
import type { Point } from '../units/unit';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';
import { marchRaids } from './raid-behaviour';

/** Where a raid comes from that doesn't leave red's camp, and what it heads for. */
export interface RaidEntry {
  /** Its units come in here, out of the player's sight (AC-TUT-001.6). */
  edge: MapEdge;
  /**
   * In tiles. It heads for the target nearest to this place, as others do for that nearest to the
   * camp.
   */
  from: Point;
  targets: RaidTarget[];
  /** The ticks in which none of its units found a place at the edge. */
  waited: number;
}

/** One raid on its way. Plain data (A-1.13). */
export interface Raid {
  /** Its own among the raids of the mission, also where two have the same number. */
  key: number;
  /** Whether it was sent with the debug tools, as an extra raid (D-31.7). */
  byHand: boolean;
  /** Null for one that leaves red's buildings and heads for what the scenario says. */
  entry: RaidEntry | null;
  /** Which raid of the mission it is, counting from 1. */
  number: number;
  /** Which of the two routes across the map it takes, by the marker on the map. */
  route: 1 | 2;
  /** The ids of the raiders that are on the map and still alive. */
  unitIds: number[];
  /** The units that haven't come out of their building or in from the edge yet, for want of room. */
  waiting: UnitType[];
  /** The ids of the raiders that have passed the marker. */
  passed: number[];
  /** The player's unit or building the raid heads for, or null if there is no target. */
  targetId: number | null;
}

/** The raids of a mission. */
export interface RaidState {
  /** What the raids of this mission head for. */
  targets: RaidTarget[];
  /** The tick on which the next raid starts, or null while the player has no target. */
  nextTick: number | null;
  /** How many raids have been sent. The next one is raid number `sent + 1`. */
  sent: number;
  /** How many raids have been put on their way, those sent by hand included. */
  made: number;
  /** The raids that still have raiders alive or waiting. */
  active: Raid[];
}

export function createRaidState(targets: readonly RaidTarget[] = []): RaidState {
  return {
    targets: targets.map((target) => ({ ...target })),
    nextTick: null,
    sent: 0,
    made: 0,
    active: [],
  };
}

/**
 * When raid number `sent + 1` starts, in seconds from when the first target entered the
 * game, and with which units (AC-MIS-002.1).
 */
export function raidPlan(sent: number): { time: number; units: RaidForce } {
  const { scheduled, repeating } = VALUES.raids;
  const fixed = scheduled[sent];
  if (fixed) return fixed;
  const last = scheduled[scheduled.length - 1];
  const after = sent - scheduled.length + 1;
  return { time: (last?.time ?? 0) + after * repeating.interval, units: repeating.units };
}

/** How many ticks raid number `sent + 1` comes after the one before, or after the target. */
function waitBefore(sent: number): number {
  const before = sent === 0 ? 0 : raidPlan(sent - 1).time;
  return secondsToTicks(raidPlan(sent).time - before);
}

/** The route of raid number `sent + 1`: raids alternate, the first taking route 1 (AC-MIS-002.4). */
export function routeOf(sent: number): 1 | 2 {
  return sent % 2 === 0 ? 1 : 2;
}

/** The map marker a raid on a route passes through, or undefined if the map has none. */
export function markerOf(state: MissionState, route: 1 | 2): Point | undefined {
  const tile = (route === 1 ? state.map.routeMarkers1 : state.map.routeMarkers2)[0];
  return tile && { x: tile.x + 0.5, y: tile.y + 0.5 };
}

/** A raid that hasn't started. */
export interface NextRaid {
  number: number;
  route: 1 | 2;
  units: RaidForce;
  /**
   * How many ticks until it starts. While the timer stands still, how many from when a
   * target enters the game.
   */
  ticks: number;
}

/** The raids that haven't started. */
export interface RaidForecast {
  /** What the timer waits for while the player has no target, or null while it runs. */
  waitingFor: RaidTarget[] | null;
  /** The next raids in order. None in a mission without raids. */
  raids: NextRaid[];
}

/** How many raids the forecast gives at least, so that the repeating ones show too. */
const FORECAST_LEAST = 3;

/**
 * The raids that haven't started: every scheduled one, and always at least three, with when
 * `raid` will start each if the player has a target all along (AC-APP-006.5). Changes
 * nothing.
 */
export function nextRaids(state: MissionState): RaidForecast {
  const { targets, nextTick, sent } = state.raids;
  if (targets.length === 0) return { waitingFor: null, raids: [] };
  const waiting = nearestRaidTarget(state) === null;
  const count = Math.max(FORECAST_LEAST, VALUES.raids.scheduled.length - sent);
  const raids: NextRaid[] = [];
  let ticks = 0;
  for (let index = sent; index < sent + count; index++) {
    if (index > sent || waiting) ticks += waitBefore(index);
    // A target that the timer hasn't seen yet starts it in the next tick.
    else ticks = nextTick === null ? 1 + waitBefore(index) : nextTick - state.tick;
    const units = { ...raidPlan(index).units };
    raids.push({ number: index + 1, route: routeOf(index), units, ticks });
  }
  return { waitingFor: waiting ? targets.map((target) => ({ ...target })) : null, raids };
}

/** A raid that has started and still has raiders. */
export interface RaidOnTheWay {
  key: number;
  number: number;
  route: 1 | 2;
  byHand: boolean;
  /** The raiders that are left, those still waiting included. */
  left: number;
  /** How many of them still wait for a free exit. */
  waiting: number;
}

/** The raids on their way, the oldest first (AC-APP-006.5). Changes nothing. */
export function raidsOnTheWay(state: MissionState): RaidOnTheWay[] {
  return state.raids.active.map(({ key, number, route, byHand, unitIds, waiting }) => ({
    key,
    number,
    route,
    byHand,
    left: unitIds.length + waiting.length,
    waiting: waiting.length,
  }));
}

/** Which building makes a kind of raider (AC-MIS-002.2). */
const SOURCE: Record<keyof RaidForce, BuildingType> = {
  rifleInfantry: 'barracks',
  rocketInfantry: 'barracks',
  mainTank: 'vehicleFactory',
  scoutVehicle: 'vehicleFactory',
};

/** In the order in which they come out. */
const RAIDER_TYPES = ['rifleInfantry', 'rocketInfantry', 'mainTank', 'scoutVehicle'] as const;

/** Red's camp centre, or where red's camp was if it is gone. */
export function redCampPoint(state: MissionState): Point {
  const camp = buildingsOf(state, 'red', 'campCentre')[0];
  if (camp) return middleOf(camp);
  const { x, y } = redStartOf(state.map);
  return { x: x + 0.5, y: y + 0.5 };
}

/**
 * The blue unit or building nearest to red's camp that is a target of the mission's raids,
 * or null if there is none (AC-MIS-002.3).
 */
export function nearestRaidTarget(state: MissionState): number | null {
  const { targets } = state.raids;
  return targets.length === 0 ? null : nearestTarget(state, targets, redCampPoint(state));
}

/**
 * The blue unit or building nearest to a place that is one of the targets, or null if there is
 * none. A building counts once it is finished, but never a wall, whatever the targets say
 * (AC-BLD-006.6). Of two equally near, the unit, then the lower id.
 */
function nearestTarget(
  state: MissionState,
  targets: readonly RaidTarget[],
  from: Point,
): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  for (const unit of state.units) {
    if (unit.faction !== 'blue' || unit.health <= 0 || !isWantedUnit(targets, unit.type)) continue;
    const distance = Math.hypot(unit.x - from.x, unit.y - from.y);
    if (distance < bestDistance) {
      best = unit.id;
      bestDistance = distance;
    }
  }
  for (const building of state.buildings) {
    if (building.faction !== 'blue' || building.health <= 0 || !building.finished) continue;
    if (building.type === 'wall') continue;
    if (!isWantedBuilding(targets, building.type)) continue;
    const distance = distanceToBuilding(building, from);
    if (distance < bestDistance) {
      best = building.id;
      bestDistance = distance;
    }
  }
  return best;
}

function isWantedUnit(targets: readonly RaidTarget[], type: UnitType): boolean {
  return targets.some((one) => 'unit' in one && (one.unit === 'any' || one.unit === type));
}

function isWantedBuilding(targets: readonly RaidTarget[], type: BuildingType): boolean {
  return targets.some(
    (one) => 'building' in one && (one.building === 'any' || one.building === type),
  );
}

/**
 * Red's raids (REQ-MIS-002). Starts each at its time, lets its units out of red's barracks
 * and vehicle factory at no cost, or in from the edge, and sends them on. Run it every tick, after
 * `look` and `attack`.
 */
export function raid(state: MissionState): void {
  const { raids } = state;
  const campTargetId = nearestRaidTarget(state);
  scheduleRaids(state, campTargetId);
  const nearestTargetOf = ({ entry }: Raid) =>
    entry ? nearestTarget(state, entry.targets, entry.from) : campTargetId;
  const crowded = new Set<UnitType>();
  for (const one of raids.active) {
    if (one.waiting.length === 0) continue;
    // Without a target nobody sets out any more, or they would come at once with the next one.
    if (nearestTargetOf(one) === null) one.waiting = [];
    else if (one.entry) comeIn(state, one, one.entry);
    else leaveBuildings(state, one, crowded);
  }
  if (raids.active.length > 0) marchRaids(state, nearestTargetOf);
  raids.active = raids.active.filter((one) => one.unitIds.length > 0 || one.waiting.length > 0);
}

/**
 * Starts the next raid once its time has come. The timer runs only while the player has a
 * target, and starts anew when there is one again (AC-MIS-002.6).
 */
function scheduleRaids(state: MissionState, targetId: number | null): void {
  const { raids } = state;
  if (targetId === null) {
    raids.nextTick = null;
    return;
  }
  raids.nextTick ??= state.tick + waitBefore(raids.sent);
  if (state.tick < raids.nextTick) return;
  makeRaid(state, raids.sent, targetId, false);
  raids.sent++;
  raids.nextTick += waitBefore(raids.sent);
}

/** Puts raid number `index + 1` on its way, with all its units still inside. */
function makeRaid(state: MissionState, index: number, targetId: number, byHand: boolean): void {
  const { units } = raidPlan(index);
  addRaid(state, units, {
    byHand,
    entry: null,
    number: index + 1,
    route: routeOf(index),
    targetId,
  });
}

function addRaid(
  { raids }: MissionState,
  units: RaidForce,
  raid: Pick<Raid, 'byHand' | 'entry' | 'number' | 'route' | 'targetId'>,
): void {
  const waiting = RAIDER_TYPES.flatMap((type) => Array<UnitType>(units[type] ?? 0).fill(type));
  raids.active.push({ key: ++raids.made, ...raid, unitIds: [], waiting, passed: [] });
}

/** A raid that a mission's script sends. */
export interface EdgeRaid extends Readonly<Omit<RaidEntry, 'targets' | 'waited'>> {
  /** Which raid of the mission it is, counting from 1. */
  number: number;
  units: RaidForce;
  targets: readonly RaidTarget[];
}

/**
 * Sends a raid in from an edge of the map, for a mission without a camp of red (AC-TUT-004.6). Its
 * units appear when `raid` runs, where the player doesn't see it if there is such a place. Otherwise it is a raid
 * like any other.
 */
export function sendRaidFromEdge(
  state: MissionState,
  { number, units, edge, from, targets }: EdgeRaid,
): void {
  const entry: RaidEntry = {
    edge,
    from: { ...from },
    targets: targets.map((target) => ({ ...target })),
    waited: 0,
  };
  const targetId = nearestTarget(state, targets, from);
  addRaid(state, units, { byHand: false, entry, number, route: routeOf(number - 1), targetId });
}

/** Lets the units of a raid that still wait in from its edge, as many as find room. */
function comeIn(state: MissionState, one: Raid, entry: RaidEntry): void {
  const { edge, from, waited } = entry;
  const target =
    state.units.find(({ id }) => id === one.targetId) ??
    state.buildings.find(({ id }) => id === one.targetId);
  const to = !target ? from : 'hullAngle' in target ? target : middleOf(target);
  const group: EdgeGroup = { faction: 'red', units: one.waiting, edge, to, waited };
  one.unitIds.push(...enterFromEdge(state, group));
  entry.waited = group.waited;
}

/**
 * Sends the units of a raid at once, as an extra one: the timer and the next raid stay as
 * they are (AC-APP-006.6, D-31.7). The units leave their buildings when `raid` runs.
 * Ignored if the number isn't a whole number from 1, or while the player has no target (D-28.2).
 */
export function sendRaid(state: MissionState, number: number): void {
  if (!Number.isSafeInteger(number) || number < 1) return;
  const targetId = nearestRaidTarget(state);
  if (targetId === null) return;
  makeRaid(state, number - 1, targetId, true);
}

/**
 * Has units that came from the edge of the map go for a target as a raid, and returns its key.
 * They join the raid with the given key if it still has raiders. It isn't one of the raids that
 * the timer sends, so it doesn't count among those.
 */
export function joinRaid(
  state: MissionState,
  key: number | undefined,
  unitIds: readonly number[],
  targetId: number,
): number {
  const { raids } = state;
  const raid = raids.active.find((one) => one.key === key);
  if (raid) {
    raid.unitIds.push(...unitIds);
    return raid.key;
  }
  const made = ++raids.made;
  raids.active.push({
    key: made,
    byHand: false,
    entry: null,
    number: made,
    route: 1,
    unitIds: [...unitIds],
    waiting: [],
    passed: [],
    targetId,
  });
  return made;
}

/**
 * Puts the units of a raid that are still inside on the exit of the building that makes
 * them. Those whose building is gone never come (AC-MIS-002.2). A unit whose exit is
 * crowded comes in a later tick. `crowded` collects the types that found no free exit in
 * this tick, in any raid, so that a long queue doesn't search the same exits again.
 */
function leaveBuildings(state: MissionState, one: Raid, crowded: Set<UnitType>): void {
  const sources = new Map<BuildingType, ReturnType<typeof buildingsOf>[number] | undefined>();
  one.waiting = one.waiting.filter((type) => {
    const kind = SOURCE[type as keyof RaidForce];
    if (!sources.has(kind)) {
      sources.set(
        kind,
        buildingsOf(state, 'red', kind).find(
          (building) => building.finished && building.health > 0,
        ),
      );
    }
    const source = sources.get(kind);
    if (!source) return false;
    if (crowded.has(type)) return true;
    const unit = createAtExit(state, source, type);
    if (unit) one.unitIds.push(unit.id);
    else crowded.add(type);
    return !unit;
  });
}
