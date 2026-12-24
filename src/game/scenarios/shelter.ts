import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import type { Scenario } from './scenario';

/** Narrow enough that a phone shows both shades at the zoom a mission starts with. */
const MAP: MapDefinition = {
  name: 'Shelter',
  rows: [
    '################',
    '#..............#',
    '#...####.......#',
    '#...####h......#',
    '#....hhhh......#',
    '#..............#',
    '#..............#',
    '#......B.......#',
    '#..............#',
    '#..............#',
    '#...#####......#',
    '#...#####h.....#',
    '#....hhhhh.....#',
    '#..............#',
    '#.............R#',
    '################',
  ],
  objects: [
    { kind: 'overhang', x: 4, y: 2 },
    { kind: 'wreck', x: 4, y: 10 },
  ],
};

/** Where each unit stands, in tiles from `B`: each type once in the shade and once in the open. */
const UNITS: [UnitType, number, number][] = [
  ['rifleInfantry', -2, -3],
  ['mainTank', 0, -3],
  ['scoutVehicle', 1, -4],
  ['rocketInfantry', -2, 5],
  ['harvester', 0, 5],
  ['mobileCamp', 2, 5],

  ['rifleInfantry', -2, -1],
  ['mainTank', 0, -1],
  ['scoutVehicle', 2, -1],
  ['rocketInfantry', -2, 1],
  ['harvester', 0, 1],
  ['mobileCamp', 2, 1],
];

/**
 * A development scenario with a rock overhang and a wreck, and units inside and outside
 * their shade, to check that those inside stay easy to see (AC-MAP-004.3). Start it with
 * `?scenario=shelter`. It isn't part of a player's path.
 */
export const SHELTER: Scenario = {
  name: 'shelter',
  map: MAP,
  uncovered: true,
  units: UNITS.map(([type, dx, dy]) => ({ type, faction: 'blue', dx, dy })),
};
