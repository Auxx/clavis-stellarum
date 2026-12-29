import type { MapDefinition } from '../map/load-map';
import type { BuildingType, UnitType } from '../values';
import type { Scenario } from './scenario';

/** Small, so that all of it is near. The field is behind a hook of rock. */
const MAP: MapDefinition = {
  name: 'Movement',
  rows: [
    '########################',
    '#......................#',
    '#......................#',
    '#....##..........###...#',
    '#....##..........#.....#',
    '#.............#..#.ss..#',
    '#.............#..#.ss..#',
    '#..B..........#..####..#',
    '#......................#',
    '#......................#',
    '#..............##......#',
    '#...#..........##...R..#',
    '#...#..................#',
    '#......................#',
    '########################',
  ],
};

/** Where each unit stands, in tiles from `B`. */
const UNITS: [UnitType, number, number][] = [
  ['rifleInfantry', 0, 0],
  ['rocketInfantry', 0, 2],
  ['mainTank', 2, 0],
  ['harvester', 2, 2],
  ['mobileCamp', 0, -3],
  ['scoutVehicle', -2, -3],
  ['repairBot', -2, -2],
  ['arcBot', 0, -1.5],
  ['mech', 5, -4],
  ['artillery', 7, -4],
  ['augmentedTrooper', 0, 4],
  ['tamedBeast', -2, 2],
  ['chimera', 3, 5],
  ['shieldCarrier', 2, -2],
  ['workers', 2, 4],
];

/** The top-left tile of each building, in tiles from `B`. The ways between them are one tile wide. */
const CAMP: [BuildingType, number, number][] = [
  ['fuelPlant', 4, -1],
  ['substrateRefinery', 7, -1],
  ['barracks', 4, 2],
  ['vehicleFactory', 7, 2],
];

/**
 * A development scenario for watching how units drive round corners (AC-UNT-003.7): one unit
 * of each type close to rocks and to buildings with narrow ways between them, and no enemies.
 * The harvester works by itself. Start it from the list of `?test`. It isn't part of a
 * player's path.
 */
export const MOVEMENT: Scenario = {
  name: 'movement',
  map: MAP,
  uncovered: true,
  units: UNITS.map(([type, dx, dy]) => ({ type, faction: 'blue', dx, dy })),
  buildings: CAMP.map(([type, dx, dy]) => ({ type, faction: 'blue', dx, dy })),
};
