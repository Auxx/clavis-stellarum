import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { createAtExit } from '../buildings/exit';
import { workingClinics } from '../buildings/gene-clinic';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { redStartOf } from '../map/map-data';
import type { MissionState } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import { type EdgeGroup, enterFromEdge, type MapEdge } from '../story/reinforcements';
import { mutateByChance } from '../units/living';
import { isUnit, type Point, type Unit } from '../units/unit';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';
import { hasGivenUp } from './gave-up';
import { buildingsOfOutpost } from './guards';
import { marchRaids } from './raid-behaviour';

/** Where a raid of a script comes from, and what it heads for. */
export interface RaidEntry {
  /**
   * Its units come in from this edge, out of the player's sight (AC-TUT-001.6), or out of the
   * buildings of this outpost, by the name of its guard group.
   */
  source: { edge: MapEdge } | { outpost: string };
  /**
   * In tiles. It heads for the target nearest to this place, as others do for that nearest to the
   * camp.
   */
  at: Point;
  targets: RaidTarget[];
  /** What it takes once none of the targets is left. */
  lastTargets: RaidTarget[];
  /** The ticks in which none of its units found a place at the edge. */
  waited: number;
  /** Has each living unit that sets out get a mutation while a gene clinic of the outpost works. Left out if not. */
  mutates?: true;
  /** Has them come in without a target too, and wait at the edge until there is one. Left out if not. */
  comesAnyway?: true;
}

/** One raid on its way. Plain data (A-1.13). */
export interface Raid {
  /** Its own among the raids of the mission, also where two have the same number. */
  key: number;
  /** Whose raiders they are. */
  faction: Faction;
  /** Whether it was sent with the debug tools, as an extra raid (D-31.7). */
  byHand: boolean;
  /** Null for one that leaves any of its faction's buildings and heads for what the scenario says. */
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
  /** Whose raids the timer sends. A script says it of its own. */
  faction: Faction;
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

export function createRaidState(
  targets: readonly RaidTarget[] = [],
  faction: Faction = 'red',
): RaidState {
  return {
    faction,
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

/** Which building makes a kind of raider (AC-MIS-002.2), or null for one that only comes in from an edge. */
const SOURCE: Record<keyof RaidForce, BuildingType | null> = {
  rifleInfantry: 'barracks',
  rocketInfantry: 'barracks',
  mainTank: 'vehicleFactory',
  scoutVehicle: 'vehicleFactory',
  augmentedTrooper: 'barracks',
  tamedBeast: 'barracks',
  chimera: null,
};

/** In the order in which they come out. */
const RAIDER_TYPES = [
  'rifleInfantry',
  'rocketInfantry',
  'mainTank',
  'scoutVehicle',
  'augmentedTrooper',
  'tamedBeast',
  'chimera',
] as const satisfies (keyof RaidForce)[];

/**
 * The camp centre of whoever the timer sends raids for, or where the camp was if it is
 * gone: the map's `R`, which is theirs in a mission with such raids.
 */
function raidCampPoint(state: MissionState): Point {
  const camp = buildingsOf(state, state.raids.faction, 'campCentre')[0];
  if (camp) return middleOf(camp);
  const { x, y } = redStartOf(state.map);
  return { x: x + 0.5, y: y + 0.5 };
}

/**
 * The blue unit or building nearest to the raiders' camp that is a target of the mission's raids,
 * or null if there is none (AC-MIS-002.3).
 */
export function nearestRaidTarget(state: MissionState): number | null {
  const { targets } = state.raids;
  return targets.length === 0 ? null : nearestTarget(state, targets, raidCampPoint(state));
}

/**
 * The blue unit or building nearest to a place that is one of the targets, or null if there is
 * none. A building counts once it is finished, but never a wall, whatever the targets say
 * (AC-BLD-006.6). Of two equally near, the unit, then the lower id.
 */
export function nearestTarget(
  state: MissionState,
  targets: readonly RaidTarget[],
  from: Point,
): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  for (const unit of state.units) {
    if (
      unit.faction !== 'blue' ||
      unit.health <= 0 ||
      unit.workers ||
      !isWantedUnit(targets, unit.type)
    )
      continue;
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
 * The opponents' raids (REQ-MIS-002). Starts each at its time, lets its units out of its faction's
 * barracks and vehicle factory at no cost, or in from the edge, and sends them on. Run it every tick, after
 * `look` and `attack`.
 */
export function raid(state: MissionState): void {
  const { raids } = state;
  const campTargetId = nearestRaidTarget(state);
  scheduleRaids(state, campTargetId);
  const nearestTargetOf = ({ entry }: Raid) =>
    entry
      ? (nearestTarget(state, entry.targets, entry.at) ??
        nearestTarget(state, entry.lastTargets, entry.at))
      : campTargetId;
  const crowded = new Set<string>();
  for (const one of raids.active) {
    const { entry, waiting } = one;
    if (waiting.length === 0) continue;
    // Without a target nobody sets out any more, or they would come at once with the next one.
    // A script may have named a building that is none of its targets, which counts while it stands.
    // An attack that has to be beaten comes all the same, or it would count as beaten.
    if (
      nearestTargetOf(one) === null &&
      !entry?.comesAnyway &&
      !(entry && isStanding(state, one.targetId))
    ) {
      one.waiting = [];
    } else if (!entry) {
      leaveBuildings(state, one, buildingsOf(state, one.faction), crowded);
    } else if ('edge' in entry.source) {
      comeIn(state, one, entry, entry.source.edge);
    } else {
      leaveBuildings(state, one, buildingsOfOutpost(state, entry.source.outpost), crowded);
    }
  }
  if (raids.active.length > 0) marchRaids(state, nearestTargetOf);
  raids.active = raids.active.filter((one) => one.unitIds.length > 0 || one.waiting.length > 0);
}

function isStanding({ units, buildings }: MissionState, id: number | null): boolean {
  const has = (one: { id: number; health: number }) => one.id === id && one.health > 0;
  return units.some(has) || buildings.some(has);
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
    faction: state.raids.faction,
    byHand,
    entry: null,
    number: index + 1,
    route: routeOf(index),
    targetId,
  });
}

function addRaid(
  state: MissionState,
  units: RaidForce,
  raid: Pick<Raid, 'faction' | 'byHand' | 'entry' | 'number' | 'route' | 'targetId'>,
): void {
  if (hasGivenUp(state, raid.faction)) return;
  const { raids } = state;
  const waiting = RAIDER_TYPES.flatMap((type) => Array<UnitType>(units[type] ?? 0).fill(type));
  raids.active.push({ key: ++raids.made, ...raid, unitIds: [], waiting, passed: [] });
}

/** A raid that a mission's script sends. */
export interface ScriptRaid {
  /** Which raid of the mission it is, counting from 1. */
  number: number;
  units: RaidForce;
  /**
   * A building to go for, finished or not, or a unit, whether it is one of the targets or not, or a
   * place, to go for the target nearest to it. Raiders follow a group of workers whoever has it.
   */
  at: Point | Building | Unit;
  /** What it takes once that is gone: the nearest to the place, or to where the building or unit was when the raid was sent. */
  targets: readonly RaidTarget[];
  /** What it takes once none of those is left, the nearest first too. Leave out for nothing. */
  lastTargets?: readonly RaidTarget[];
  /** Has them come in without any target too, and wait where they are until there is one. Leave out to have none set out. */
  comesAnyway?: boolean;
}

/** A raid that a script sends out of an outpost. */
export interface OutpostRaid extends ScriptRaid {
  /** The name of the outpost's guard group. */
  outpost: string;
  /**
   * Gives each living unit of Shinsei's one mutation as it comes out, if a gene clinic of the outpost works at
   * that moment (AC-WAR-002.8, AC-WAR-009.2). Leave out for none.
   */
  mutates?: boolean;
}

/** The share of a force that comes from one of several edges. The first gets what can't be split. */
export function shareOf(units: RaidForce, index: number, edges: number): RaidForce {
  const shares = Object.entries(units).map(([type, count]) => [
    type,
    Math.ceil((count - index) / edges),
  ]);
  return Object.fromEntries(shares) as RaidForce;
}

/**
 * Sends a raid in from an edge of the map, for a mission without a camp of the raiders'
 * (AC-TUT-004.6). It is red's if not said. Its
 * units appear when `raid` runs, where the player doesn't see it if there is such a place. Otherwise it is a raid
 * like any other.
 */
export function sendRaidFromEdge(
  state: MissionState,
  raid: ScriptRaid & { edge: MapEdge; faction?: Faction },
): void {
  sendScriptRaid(state, raid, raid.faction ?? 'red', { edge: raid.edge });
}

/**
 * Sends a raid out of the barracks and vehicle factory of one outpost, at no cost, for whoever
 * holds it. They leave when
 * `raid` runs, and those whose building is gone never come (AC-MIS-002.2). Throws if there is no
 * guard group of that name.
 */
export function sendRaidFromOutpost(state: MissionState, raid: OutpostRaid): void {
  const { outpost, mutates = false } = raid;
  const group = state.guardGroups.find(({ name }) => name === outpost);
  if (!group) {
    throw new Error(`There is no outpost "${outpost}"`);
  }
  sendScriptRaid(state, raid, group.faction, { outpost }, mutates);
}

function sendScriptRaid(
  state: MissionState,
  { number, units, at, targets, lastTargets = [], comesAnyway = false }: ScriptRaid,
  faction: Faction,
  source: RaidEntry['source'],
  mutates = false,
): void {
  const named = 'builtTicks' in at || 'hullAngle' in at ? at : null;
  const place = named && !isUnit(named) ? middleOf(named) : { x: at.x, y: at.y };
  const entry: RaidEntry = {
    source,
    at: place,
    targets: targets.map((target) => ({ ...target })),
    lastTargets: lastTargets.map((target) => ({ ...target })),
    waited: 0,
    ...(mutates && { mutates }),
    ...(comesAnyway && { comesAnyway }),
  };
  const targetId = named
    ? named.id
    : (nearestTarget(state, targets, place) ?? nearestTarget(state, lastTargets, place));
  addRaid(state, units, {
    faction,
    byHand: false,
    entry,
    number,
    route: routeOf(number - 1),
    targetId,
  });
}

/** Lets the units of a raid that still wait in from its edge, as many as find room. */
function comeIn(state: MissionState, one: Raid, entry: RaidEntry, edge: MapEdge): void {
  const { at, waited } = entry;
  const target =
    state.units.find(({ id }) => id === one.targetId) ??
    state.buildings.find(({ id }) => id === one.targetId);
  const to = !target ? at : 'hullAngle' in target ? target : middleOf(target);
  const group: EdgeGroup = { faction: one.faction, units: one.waiting, edge, to, waited };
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
  faction: Faction,
  key: number | undefined,
  unitIds: readonly number[],
  targetId: number,
): number {
  const { raids } = state;
  // Nothing of a side that has given up is a raid any more (AC-WAR-011.6).
  if (hasGivenUp(state, faction)) return raids.made;
  const raid = raids.active.find((one) => one.key === key);
  if (raid) {
    raid.unitIds.push(...unitIds);
    return raid.key;
  }
  const made = ++raids.made;
  raids.active.push({
    key: made,
    faction,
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
 * Puts the units of a raid that are still inside on the exit of the one of `from` that makes
 * them. Those whose building is gone never come (AC-MIS-002.2), and neither does one that no
 * building makes. A unit whose exit is crowded comes in a later tick. `crowded` collects the
 * buildings that had no free exit for a type in this tick, in any raid, so that a long queue
 * doesn't search the same exits again.
 */
function leaveBuildings(
  state: MissionState,
  one: Raid,
  from: readonly Building[],
  crowded: Set<string>,
): void {
  const sources = new Map<BuildingType, Building | undefined>();
  one.waiting = one.waiting.filter((type) => {
    const kind = SOURCE[type as keyof RaidForce];
    if (kind === null) return false;
    if (!sources.has(kind)) {
      sources.set(
        kind,
        from.find((building) => building.type === kind && building.finished && building.health > 0),
      );
    }
    const source = sources.get(kind);
    if (!source) return false;
    const exit = `${source.id} ${type}`;
    if (crowded.has(exit)) return true;
    const unit = createAtExit(state, source, type);
    if (unit) {
      one.unitIds.push(unit.id);
      // A clinic at another place changes nobody here (AC-WAR-009.2).
      if (
        one.entry?.mutates &&
        unit.living &&
        workingClinics(state).some((clinic) => from.includes(clinic))
      ) {
        mutateByChance(state, unit, unit.living);
      }
    } else crowded.add(exit);
    return !unit;
  });
}
