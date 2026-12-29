import { trainingSpeedOf } from '../bonuses';
import { secondsToTicks } from '../clock';
import { factionFuel } from '../economy/fuel';
import { overchargedSpeed } from '../economy/overcharge';
import { missingFor, type Cost, refund, spend } from '../economy/resources';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { startTravel } from '../units/unit';
import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Building } from './building';
import { createAtExit, defaultRally } from './exit';

/** What each production building makes (REQ-UNT-001). */
export const PRODUCES: Partial<Record<BuildingType, readonly UnitType[]>> = {
  barracks: ['rifleInfantry', 'rocketInfantry', 'augmentedTrooper', 'tamedBeast'],
  vehicleFactory: [
    'mainTank',
    'harvester',
    'mobileCamp',
    'scoutVehicle',
    'repairBot',
    'arcBot',
    'mech',
    'artillery',
    'shieldCarrier',
  ],
};

/** The units that only one faction makes (AC-UNT-001.1). */
const UNIQUE_UNITS: Partial<Record<UnitType, Faction>> = {
  arcBot: 'blue',
  augmentedTrooper: 'green',
  tamedBeast: 'green',
  shieldCarrier: 'blue',
};

/**
 * The units that a building of a faction makes in this mission, which may not offer all of
 * them (AC-TUT-001.2).
 */
export function unitsMadeIn(
  state: Pick<MissionState, 'canMake'>,
  faction: Faction,
  building: BuildingType,
): UnitType[] {
  return (PRODUCES[building] ?? []).filter(
    (unit) => state.canMake.units.includes(unit) && (UNIQUE_UNITS[unit] ?? faction) === faction,
  );
}

/** What a unit costs. */
function costOf(type: UnitType): Cost {
  const { substrate, water } = VALUES.units[type];
  return { substrate, water };
}

/** A finished production building of a faction, or undefined. */
function productionBuilding(
  state: MissionState,
  faction: Faction,
  buildingId: number,
): Building | undefined {
  const building = state.buildings.find(({ id }) => id === buildingId);
  if (!building || building.faction !== faction || !building.finished || building.health <= 0) {
    return undefined;
  }
  return Object.hasOwn(PRODUCES, building.type) ? building : undefined;
}

/** The production state of a building, made when first needed. */
function productionOf(building: Building) {
  return (building.production ??= { queue: [], progress: 0, rally: null });
}

/**
 * Adds a unit to the end of a building's queue and takes its full cost at once
 * (AC-BLD-003.2, 003.3). Does nothing, and returns false, if the building can't make that
 * unit for the faction in this mission, the queue is full or the faction can't afford it
 * (AC-ECO-001.3).
 */
export function enqueueUnit(
  state: MissionState,
  faction: Faction,
  buildingId: number,
  unitType: UnitType,
): boolean {
  const building = productionBuilding(state, faction, buildingId);
  if (!building || !unitsMadeIn(state, faction, building.type).includes(unitType)) return false;
  if ((building.production?.queue.length ?? 0) >= VALUES.production.queueLimit) return false;
  if (missingFor(state.resources[faction], costOf(unitType)).length > 0) return false;
  spend(state.resources[faction], costOf(unitType));
  productionOf(building).queue.push(unitType);
  return true;
}

/**
 * Removes the unit at a place in the queue and returns its full cost (AC-BLD-003.3). The
 * unit in progress is the first; the next one then starts from the beginning. Does nothing
 * if another type of unit is at that place, because the queue may have moved on since the
 * player chose. Says whether it removed one.
 */
export function dequeueUnit(
  state: MissionState,
  faction: Faction,
  buildingId: number,
  index: number,
  unitType: UnitType,
): boolean {
  const building = productionBuilding(state, faction, buildingId);
  const queue = building?.production?.queue;
  if (!building || !queue || queue[index] !== unitType) return false;
  queue.splice(index, 1);
  refund(state.resources[faction], costOf(unitType));
  if (index === 0) productionOf(building).progress = 0;
  return true;
}

/**
 * Sets where the units a building makes gather, in tiles (AC-BLD-003.5). On a tile they
 * can't enter they go as near as they can, as with a move order.
 */
export function setRally(
  state: MissionState,
  faction: Faction,
  buildingId: number,
  x: number,
  y: number,
): boolean {
  const building = productionBuilding(state, faction, buildingId);
  if (!building || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < 0 || y < 0 || x >= state.map.width || y >= state.map.height) return false;
  productionOf(building).rally = { x, y };
  return true;
}

/**
 * Lets the first unit in each queue progress by one tick, scaled by the fuel efficiency
 * of its faction (AC-ECO-004.3), and faster in an overcharge (AC-BLD-008.5). A finished unit leaves the building and goes to the
 * rally point. If the way out is blocked it waits, and the queue stands still
 * (AC-BLD-003.6). An unfinished or destroyed building makes nothing.
 */
export function produceUnits(state: MissionState): void {
  const efficiency = new Map<Faction, number>();
  for (const building of state.buildings) {
    const production = building.production;
    const next = production?.queue[0];
    if (!production || next === undefined || !building.finished || building.health <= 0) continue;
    let speed = efficiency.get(building.faction);
    if (speed === undefined) {
      speed =
        factionFuel(state, building.faction).efficiency *
        overchargedSpeed(state, building.faction) *
        trainingSpeedOf(state, building.faction);
      efficiency.set(building.faction, speed);
    }
    const needed = secondsToTicks(VALUES.units[next].buildTime);
    production.progress = Math.min(needed, production.progress + speed);
    if (production.progress < needed) continue;
    const unit = createAtExit(state, building, next);
    if (!unit) continue;
    production.queue.shift();
    production.progress = 0;
    const rally = production.rally ?? defaultRally(building);
    startTravel(unit, rally.x, rally.y);
  }
}
