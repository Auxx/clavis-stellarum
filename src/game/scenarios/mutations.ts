import type { MapDefinition } from '../map/load-map';
import { type Mutation, MUTATIONS, type UnitType } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';

/** Open ground. `B` is in the middle, so that a phone starts on the rows. */
const MAP: MapDefinition = {
  name: 'Mutations',
  rows: Array.from({ length: 25 }, (_, y) => {
    if (y === 0 || y === 24) return '#'.repeat(25);
    return y === 12 ? '#...........B...........#' : '#.......................#';
  }),
};

/** How far apart the units of a row stand, in tiles. */
const GAP = 2;

/** A unit of a type without a mutation, and then one with each, from left to right. */
function row(type: UnitType, dy: number): ScenarioUnit[] {
  const looks: readonly (readonly Mutation[])[] = [[], ...MUTATIONS.map((mutation) => [mutation])];
  return looks.map((mutations, i) => ({
    type,
    faction: 'green',
    dx: (i - (looks.length - 1) / 2) * GAP,
    dy,
    mutations,
  }));
}

/** Wounded ones, in tiles from `B`. */
const wounded = (places: readonly [UnitType, number, number][]): ScenarioUnit[] =>
  places.map(([type, dx, dy]) => ({ type, faction: 'green', dx, dy, health: 0.3 }));

/** Who looks on, out of everybody's range. */
const ONLOOKERS: readonly [UnitType, number][] = [
  ['rifleInfantry', -2],
  ['scoutVehicle', 0],
  ['mainTank', 2],
];

/**
 * A development scenario for looking at healing and mutations (REQ-UNT-013, REQ-BLD-009): augmented
 * troopers above and tamed beasts below, each without a mutation and then with thick skin, strong
 * muscles, quick legs and fast healing. Wounded units stand by green's gene clinic, where they heal
 * fast, and below the rows, out of its reach. Units of blue's at the bottom look on. Start it from
 * the list of `?test`. It isn't part of a player's path.
 */
export const MUTATIONS_SCENARIO: Scenario = {
  name: 'mutations',
  map: MAP,
  uncovered: true,
  flares: 'announced',
  units: [
    ...wounded([
      ['augmentedTrooper', -1, -5],
      ['tamedBeast', 1, -5],
    ]),
    ...row('augmentedTrooper', -2),
    ...row('tamedBeast', 0),
    ...wounded([
      ['rifleInfantry', -2, 3],
      ['tamedBeast', 0, 3],
      ['augmentedTrooper', 2, 3],
    ]),
    ...ONLOOKERS.map(([type, dx]): ScenarioUnit => ({
      type,
      faction: 'blue',
      dx,
      dy: 9,
      angle: -Math.PI / 2,
    })),
  ],
  buildings: [
    { type: 'fuelPlant', faction: 'green', dx: -3, dy: -8 },
    { type: 'geneClinic', faction: 'green', dx: 0, dy: -8 },
  ],
};
