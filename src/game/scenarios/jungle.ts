import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';

/** Thicket (`t`) and rock beside each other, with a field, ice and a nest in between. */
const MAP: MapDefinition = {
  name: 'Jungle',
  jungle: true,
  rows: [
    '############tttttttt####################',
    '#####ttttt.....ttttttttt######tttttttt##',
    '###ttttt..........ttttttttttttttttttttt#',
    '##tttt...............tttttt......ttttttt',
    '#ttt.......................n......tttttt',
    'ttt.....tt..........................tttt',
    'tt.....tttt.........tt...............ttt',
    'tt......ttt........ttttt.....iiii.....tt',
    't........t.........tttttt...iiiiii....tt',
    't...................tttt....iiiiii.....t',
    't............##......tt......iiii......t',
    't...........####.......................t',
    't..........#####................tt.....t',
    't......B....###........R.......tttt....t',
    't...........t#..................ttt....t',
    't..........ttt..................t......t',
    'tt.........tt..........................t',
    'tt...ssss............tt...............tt',
    'ttt..sssss..........tttt.......##.....tt',
    '#tt..sssss.........ttttt......####...ttt',
    '##tt..sss...........ttt......#####..tttt',
    '###ttt................t.......###..ttttt',
    '####ttttt..............................#',
    '######tttttttt.......ttttttttt.....#####',
    '##########tttttttttttttttttttttt########',
  ],
};

/** Rows of units on open ground and at the edge of the thicket, in tiles from `B`. */
const BLUE: readonly [UnitType, number, number][] = [
  ['rifleInfantry', -1, -2],
  ['rocketInfantry', 1, -2],
  ['mainTank', -1, 0],
  ['scoutVehicle', 1, 0],
  ['repairBot', 3, 0],
  ['arcBot', 3, -2],
  ['harvester', -1, 2],
  ['mobileCamp', 1, 2],
];
const GREEN: readonly [UnitType, number, number][] = [
  ['augmentedTrooper', 8, -4],
  ['tamedBeast', 10, -4],
  ['mainTank', 12, -4],
  ['chimera', 7, -6],
  ['rifleInfantry', 9, -6],
  ['rocketInfantry', 11, -6],
];

/**
 * A development scenario to see the jungle with the units of blue and green on it, and to try what thicket
 * blocks (REQ-MAP-005). Start it from the list of `?test`. It isn't part of a player's path.
 */
export const JUNGLE: Scenario = {
  name: 'jungle',
  map: MAP,
  uncovered: true,
  units: [
    ...BLUE.map(([type, dx, dy]): ScenarioUnit => ({ type, faction: 'blue', dx, dy })),
    ...GREEN.map(([type, dx, dy]): ScenarioUnit => ({
      type,
      faction: 'green',
      dx,
      dy,
      angle: Math.PI,
    })),
  ],
};
