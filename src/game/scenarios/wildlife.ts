import { secondsToTicks } from '../clock';
import type { Side } from '../faction';
import type { MapDefinition } from '../map/load-map';
import { type UnitType, VALUES } from '../values';
import { sendPack } from '../wildlife/packs';
import type { Scenario } from './scenario';

/** Narrow enough that a phone shows the whole width at the zoom a mission starts with. */
const MAP: MapDefinition = {
  name: 'Wildlife',
  rows: [
    '###########',
    '#.........#',
    '#....R....#',
    '#.........#',
    '#.........#',
    '#.........#',
    '#.......###',
    '#.......###',
    '#........n#',
    '#.........#',
    '###.......#',
    '###.......#',
    '#n........#',
    '#.........#',
    '#.........#',
    '#....B....#',
    '#.........#',
    '#.........#',
    '#.........#',
    '###########',
  ],
};

/** Both factions, too far apart to fight each other, and a slab that grazes, in tiles from `B`. */
const UNITS: [UnitType, Side, number, number][] = [
  ['rifleInfantry', 'blue', -1, 0],
  ['rifleInfantry', 'blue', 1, 0],
  ['scoutVehicle', 'blue', 3, 1],
  ['rocketInfantry', 'blue', -3, 2],
  ['harvester', 'blue', 0, 2],
  ['mobileCamp', 'blue', 3, 3],

  ['rifleInfantry', 'red', 0, -12],
  ['rifleInfantry', 'red', 2, -12],
  ['mainTank', 'red', -2, -13],
  ['harvester', 'red', 4, -13],

  ['slab', 'wildlife', -3, -9],
];

/** Seconds until the first pack, and from one to the next. */
const FIRST = 3;
const INTERVAL = 15;

/**
 * A development scenario with units of both factions, a slab and two nests, from which packs
 * of every size come in turn, to check how the animals look, move and fight (REQ-WLD-002,
 * 003). Start it with `?scenario=wildlife`. It isn't part of a player's path.
 */
export const WILDLIFE: Scenario = {
  name: 'wildlife',
  map: MAP,
  uncovered: true,
  units: UNITS.map(([type, faction, dx, dy]) => ({
    type,
    faction,
    dx,
    dy,
    angle: faction === 'blue' ? -Math.PI / 2 : Math.PI / 2,
  })),
  script: (state) => {
    const since = state.tick - secondsToTicks(FIRST);
    if (since < 0 || since % secondsToTicks(INTERVAL) !== 0) return [];
    const count = since / secondsToTicks(INTERVAL);
    const { nests } = state.map;
    const nest = nests[count % nests.length];
    const { min, max } = VALUES.packs.size;
    if (nest) sendPack(state, nest, min + (count % (max - min + 1)));
    return [];
  },
};
