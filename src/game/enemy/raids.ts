import { distanceToBuilding, middleOf } from '../buildings/building';
import { createAtExit } from '../buildings/exit';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import type { Point } from '../units/unit';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';
import { marchRaids } from './raid-behaviour';

/** One raid on its way. Plain data (A-1.13). */
export interface Raid {
  /** Which of the two routes across the map it takes, by the marker on the map. */
  route: 1 | 2;
  /** The ids of the raiders that have left a building and are still alive. */
  unitIds: number[];
  /** The units that haven't left their building yet, because its exit was crowded. */
  waiting: UnitType[];
  /** The ids of the raiders that have passed the marker. */
  passed: number[];
  /** The player's harvester or building the raid heads for, or null if there is none. */
  targetId: number | null;
}

/** The raids of a mission. */
export interface RaidState {
  /** How many raids have been sent. The next one is raid number `sent + 1`. */
  sent: number;
  /** The raids that still have raiders alive or waiting. */
  active: Raid[];
}

export function createRaidState(): RaidState {
  return { sent: 0, active: [] };
}

/** When raid number `sent + 1` starts, in seconds, and with which units (AC-MIS-002.1). */
export function raidPlan(sent: number): { time: number; units: RaidForce } {
  const { scheduled, repeating } = VALUES.raids;
  const fixed = scheduled[sent];
  if (fixed) return fixed;
  const last = scheduled[scheduled.length - 1];
  const after = sent - scheduled.length + 1;
  return { time: (last?.time ?? 0) + after * repeating.interval, units: repeating.units };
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

/** Which building makes a kind of raider (AC-MIS-002.2). */
const SOURCE: Record<keyof RaidForce, BuildingType> = {
  rifleInfantry: 'barracks',
  rocketInfantry: 'barracks',
  mainTank: 'vehicleFactory',
};

/** Red's camp centre, or where red's camp was if it is gone. */
export function redCampPoint(state: MissionState): Point {
  const camp = buildingsOf(state, 'red', 'campCentre')[0];
  if (camp) return middleOf(camp);
  return { x: state.map.redStart.x + 0.5, y: state.map.redStart.y + 0.5 };
}

/**
 * The blue harvester or building nearest to red's camp, or null if blue has none
 * (AC-MIS-002.3). Of two equally near, the harvester, then the lower id.
 */
export function nearestRaidTarget(state: MissionState): number | null {
  const from = redCampPoint(state);
  let best: number | null = null;
  let bestDistance = Infinity;
  for (const unit of state.units) {
    if (unit.faction !== 'blue' || unit.type !== 'harvester' || unit.health <= 0) continue;
    const distance = Math.hypot(unit.x - from.x, unit.y - from.y);
    if (distance < bestDistance) {
      best = unit.id;
      bestDistance = distance;
    }
  }
  for (const building of state.buildings) {
    if (building.faction !== 'blue' || building.health <= 0) continue;
    const distance = distanceToBuilding(building, from);
    if (distance < bestDistance) {
      best = building.id;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Red's raids (REQ-MIS-002). Starts each at its time, lets its units out of red's barracks
 * and vehicle factory at no cost, and sends them on. Run it every tick, after `attack`.
 */
export function raid(state: MissionState): void {
  const { raids } = state;
  startRaids(state);
  for (const one of raids.active) leaveBuildings(state, one);
  if (raids.active.length > 0) marchRaids(state);
  raids.active = raids.active.filter((one) => one.unitIds.length > 0 || one.waiting.length > 0);
}

/** Starts the next raid once its time has come. */
function startRaids(state: MissionState): void {
  const { raids } = state;
  for (;;) {
    const { time, units } = raidPlan(raids.sent);
    if (state.tick < secondsToTicks(time)) return;
    const waiting: UnitType[] = [];
    for (const type of ['rifleInfantry', 'rocketInfantry', 'mainTank'] as const) {
      for (let i = 0; i < units[type]; i++) waiting.push(type);
    }
    raids.active.push({
      route: routeOf(raids.sent),
      unitIds: [],
      waiting,
      passed: [],
      targetId: nearestRaidTarget(state),
    });
    raids.sent++;
  }
}

/**
 * Puts the units of a raid that are still inside on the exit of the building that makes
 * them. Those whose building is gone never come (AC-MIS-002.2). A unit whose exit is
 * crowded comes in a later tick.
 */
function leaveBuildings(state: MissionState, one: Raid): void {
  if (one.waiting.length === 0) return;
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
    const unit = createAtExit(state, source, type);
    if (unit) one.unitIds.push(unit.id);
    return !unit;
  });
}
