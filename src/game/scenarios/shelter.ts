import { bringFlareForward } from '../economy/flares';
import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import type { Scenario } from './scenario';

/** Narrow enough that a phone shows both shades at the zoom a mission starts with. */
const MAP: MapDefinition = {
  name: 'Shelter',
  rows: [
    '################',
    '#..............#',
    '#...####..####.#',
    '#...####h.####h#',
    '#....hhhh..hhhh#',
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
    { kind: 'overhang', x: 10, y: 2 },
    { kind: 'wreck', x: 4, y: 10 },
  ],
};

/** Seconds until the flare, which leaves 5 before it is announced. */
const FLARE_AT = 25;

/**
 * Where each unit stands, in tiles from `B`: each type once in the shade and once in the
 * open. A side has only one chimera, so that stands in the shade.
 */
const UNITS: [UnitType, number, number][] = [
  ['rifleInfantry', -2, -3],
  ['mainTank', 0, -3],
  ['scoutVehicle', 1, -4],
  ['repairBot', -1, -3],
  ['rocketInfantry', -2, 5],
  ['harvester', 0, 5],
  ['mobileCamp', 2, 5],
  ['arcBot', -1, 5],
  ['mech', 6, -3],
  ['augmentedTrooper', 1, -3],
  ['tamedBeast', 7, -3],
  ['chimera', 5, -3],
  ['artillery', 7, -4],
  ['shieldCarrier', 4, -3],
  ['workers', 2, 4],

  ['rifleInfantry', -2, -1],
  ['mainTank', 0, -1],
  ['scoutVehicle', 2, -1],
  ['repairBot', -1, -1],
  ['rocketInfantry', -2, 1],
  ['harvester', 0, 1],
  ['mobileCamp', 2, 1],
  ['arcBot', -1, 1],
  ['mech', 4, 1],
  ['augmentedTrooper', 3, -1],
  ['tamedBeast', -4, 0],
  ['artillery', 5, 1],
  ['shieldCarrier', 4, -1],
  ['workers', -3, 1],
];

/**
 * A development scenario with two rock overhangs and a wreck, and units inside and outside
 * their shade, to check that those inside stay easy to see (AC-MAP-004.3). A flare soon
 * comes and hurts light units in the open (REQ-ECO-006), to try out the warning and the
 * marks. Start it from the list of `?test`. It isn't part of a player's path.
 */
export const SHELTER: Scenario = {
  name: 'shelter',
  map: MAP,
  uncovered: true,
  flaresHurtUnits: true,
  script: (state) => {
    if (state.tick === 0) bringFlareForward(state, FLARE_AT);
    return [];
  },
  units: UNITS.map(([type, dx, dy]) => ({ type, faction: 'blue', dx, dy })),
};
