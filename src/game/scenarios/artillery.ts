import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';

/** Open ground, so that nothing is in the way of a look at a shell. */
const MAP: MapDefinition = {
  name: 'Artillery',
  rows: [
    '############################',
    ...Array<string>(6).fill('#..........................#'),
    '#..B.....................R.#',
    ...Array<string>(6).fill('#..........................#'),
    '############################',
  ],
};

/** Two vehicles, a tank to compare them with, and a scout that sees for them, in tiles from `B`. */
const BLUE: readonly [UnitType, number, number][] = [
  ['artillery', 0, 1],
  ['artillery', 0, -1],
  ['mainTank', 0, 3],
  ['scoutVehicle', 3, 0],
];

/** A group that stands close together, in reach of the artillery from the start and with nobody in its own. */
const RED: readonly [UnitType, number, number][] = [
  ['rifleInfantry', 9, -1],
  ['rifleInfantry', 9, 0],
  ['rocketInfantry', 10, -1],
  ['rocketInfantry', 10, 0],
];

/**
 * A development scenario for trying artillery (REQ-UNT-012): it fires at once at a group that only the scout
 * vehicle sees. Behind it stands a gun turret, which the scout can look at from out of its reach
 * (AC-UNT-012.7). Start it from the list of `?test`. It isn't part of a player's path.
 */
export const ARTILLERY: Scenario = {
  name: 'artillery',
  map: MAP,
  units: [
    ...BLUE.map(([type, dx, dy]): ScenarioUnit => ({ type, faction: 'blue', dx, dy })),
    ...RED.map(([type, dx, dy]): ScenarioUnit => ({
      type,
      faction: 'red',
      dx,
      dy,
      angle: Math.PI,
    })),
  ],
  buildings: [
    { type: 'gunTurret', faction: 'red', dx: 18, dy: 0 },
    { type: 'fuelPlant', faction: 'red', dx: 21, dy: -4 },
  ],
};
