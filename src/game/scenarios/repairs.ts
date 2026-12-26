import type { MapDefinition } from '../map/load-map';
import type { MissionState } from '../mission';
import type { Faction } from '../faction';
import type { BuildingType, UnitType } from '../values';
import type { Scenario } from './scenario';

/** Narrow enough that a phone shows all of it at the zoom a mission starts with. */
const MAP: MapDefinition = {
  name: 'Repairs',
  rows: Array.from({ length: 18 }, (_, y) =>
    y === 0 || y === 17 ? '##########' : y === 10 ? '#...B....#' : '#........#',
  ),
};

const START = { x: 4, y: 10 };

/** The health that the damaged ones start with. */
const DAMAGED: Partial<Record<BuildingType | UnitType, number>> = {
  barracks: 100,
  waterPump: 50,
  mainTank: 100,
};

/** The top-left tiles of the buildings, which are blue's unless another faction is given. */
const BUILDINGS: [BuildingType, number, number, Faction?][] = [
  ['vehicleFactory', 1, 1],
  ['campCentre', 5, 1],
  ['fuelPlant', 5, 5],
  // The one that the bot which is there repairs from the start.
  ['waterPump', 7, 8],
  // Too far from where new bots stop for them to repair it by themselves (AC-UNT-008.2).
  ['barracks', 1, 13],
  // For a bot to take over (REQ-UNT-010), and out of range of the tank, which would destroy it.
  ['barracks', 1, 8, 'red'],
];

/** The bot stands beside the pump, and the tank as far out as the barracks. */
const UNITS: [UnitType, number, number][] = [
  ['repairBot', 6, 8],
  ['mainTank', 7, 14],
];

/** Damages what the scenario shows repairs of, before anything moves. */
function damage(state: MissionState): [] {
  if (state.tick !== 0) return [];
  for (const thing of [...state.buildings, ...state.units]) {
    if (thing.faction !== 'blue') continue;
    thing.health = DAMAGED[thing.type] ?? thing.health;
  }
  return [];
}

/**
 * A development scenario to try out repairs and hijacking (REQ-UNT-008, REQ-UNT-010): a repair bot
 * at work on a water pump, a damaged barracks and tank that only an order has repaired, a barracks
 * of red's to hijack, and a vehicle factory that makes more bots. Start it from the list of
 * `?test`. It isn't part of a player's path.
 */
export const REPAIRS: Scenario = {
  name: 'repairs',
  map: MAP,
  uncovered: true,
  flares: 'announced',
  script: damage,
  buildings: BUILDINGS.map(([type, x, y, faction = 'blue']) => ({
    type,
    faction,
    dx: x - START.x,
    dy: y - START.y,
  })),
  units: UNITS.map(([type, x, y]) => ({
    type,
    faction: 'blue',
    dx: x - START.x,
    dy: y - START.y,
  })),
};
