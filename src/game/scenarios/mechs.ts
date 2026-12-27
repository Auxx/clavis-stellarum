import type { UnitType } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** What blue has to deploy or to look at beside a mech, in tiles from `B`. */
const BLUE: readonly [UnitType, number, number][] = [
  ['mech', -1, -2],
  ['mech', -1, 0],
  ['mech', -1, 2],
  ['arcBot', -3, -1],
  ['repairBot', -3, 1],
  ['mobileCamp', -5, 0],
];

/** Who stands out of reach of blue's units, for the player to go for or to draw near. */
const RED: readonly [UnitType, number, number][] = [
  ['mainTank', 9, -10],
  ['rocketInfantry', 9, -7],
  ['rifleInfantry', 10, -8],
];

/**
 * A development scenario for trying mechs (REQ-UNT-011): blue has three that walk, and one that is deployed
 * beside a gun turret, to tell them apart. Red has one of its own and a few units. Start it from the list of
 * `?test`. It isn't part of a player's path.
 */
export const MECHS: Scenario = {
  name: 'mechs',
  map: TEST_MISSION.map,
  units: [
    ...BLUE.map(([type, dx, dy]): ScenarioUnit => ({ type, faction: 'blue', dx, dy })),
    { type: 'mech', faction: 'blue', dx: 1, dy: -1, deployed: true },
    ...RED.map(([type, dx, dy]): ScenarioUnit => ({
      type,
      faction: 'red',
      dx,
      dy,
      angle: Math.PI,
    })),
    { type: 'mech', faction: 'red', dx: 12, dy: -9, angle: Math.PI, deployed: true },
  ],
  buildings: [
    { type: 'gunTurret', faction: 'blue', dx: 1, dy: 1 },
    { type: 'fuelPlant', faction: 'blue', dx: -5, dy: 3 },
  ],
};
