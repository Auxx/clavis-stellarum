import type { MapDefinition } from '../map/load-map';
import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioGuardGroup, ScenarioUnit } from './scenario';

const WIDTH = 70;
const HEIGHT = 36;
const START = { x: 8, y: 18 };
/** The top-left tiles of a few rocks, each two by two. */
const ROCKS = [
  { x: 20, y: 20 },
  { x: 38, y: 6 },
  { x: 40, y: 28 },
  { x: 57, y: 16 },
];

const MAP: MapDefinition = {
  name: 'Radar and guards',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      // Only there because every map has a place for red.
      if (x === 2 && y === HEIGHT - 3) return 'R';
      return ROCKS.some((rock) => (x - rock.x) >> 1 === 0 && (y - rock.y) >> 1 === 0) ? '#' : '.';
    }).join(''),
  ),
};

/** Blue's camp, by the top-left tile of each building. It has fuel to spare for a radar that it hijacks. */
const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', 2, 17],
  ['fuelPlant', 2, 11],
  ['fuelPlant', 2, 24],
];

/** Blue's units, by tile. */
const OWN: readonly [UnitType, number, number][] = [
  ['mainTank', 11, 16],
  ['mainTank', 11, 18],
  ['mainTank', 11, 20],
  ['rocketInfantry', 10, 15],
  ['rocketInfantry', 10, 21],
  ['artillery', 8, 14],
  ['artillery', 8, 22],
  ['scoutVehicle', 13, 18],
  ['repairBot', 7, 16],
  ['repairBot', 7, 20],
];

/**
 * Shinsei's buildings, by tile. With one of the two fuel plants lost, the other is not enough, and the
 * radar stops.
 */
const GARDEN: readonly [BuildingType, number, number][] = [
  ['campCentre', 55, 22],
  ['radar', 52, 28],
  ['fuelPlant', 58, 28],
  ['fuelPlant', 61, 28],
  ['geneClinic', 55, 31],
  ['gunTurret', 33, 9],
  ['gunTurret', 45, 22],
  ['gunTurret', 58, 8],
];

/**
 * The middle of each group of Shinsei's guards and their units, by tile. The first two help each other,
 * and the third is too far from the first, but near enough to the second.
 */
const GROUPS: readonly {
  name: string;
  x: number;
  y: number;
  guards: readonly [UnitType, number, number][];
}[] = [
  {
    name: 'west',
    x: 30,
    y: 10,
    guards: [
      ['augmentedTrooper', 30, 8],
      ['tamedBeast', 31, 11],
      ['mainTank', 29, 11],
    ],
  },
  {
    name: 'middle',
    x: 48,
    y: 23,
    guards: [
      ['augmentedTrooper', 47, 21],
      ['mainTank', 47, 25],
      ['chimera', 50, 23],
    ],
  },
  {
    name: 'east',
    x: 62,
    y: 9,
    guards: [
      ['augmentedTrooper', 62, 7],
      ['tamedBeast', 63, 11],
      ['mainTank', 61, 10],
    ],
  },
];

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/**
 * A development scenario to try a radar that calls guards (REQ-RAD-005): three groups of Shinsei's, their
 * radar, and a camp of blue's with what it takes to lure them, and to destroy or hijack the radar. Start it
 * from the list of `?test`. It isn't part of a player's path.
 */
export const RADAR_GUARDS: Scenario = {
  name: 'radarGuards',
  map: MAP,
  radarCallsGuards: 'green',
  guardGroups: GROUPS.map(({ name, x, y }): ScenarioGuardGroup => ({
    name,
    faction: 'green',
    ...place(x, y),
    alertRange: 9,
    chaseLimit: 13,
  })),
  units: [
    ...OWN.map(([type, x, y]): ScenarioUnit => ({ type, faction: 'blue', ...place(x, y) })),
    ...GROUPS.flatMap(({ name, guards }) =>
      guards.map(([type, x, y]): ScenarioUnit => ({
        type,
        faction: 'green',
        ...place(x, y),
        guard: name,
        ...(type === 'chimera' && { mutations: VALUES.chimeraMutations }),
      })),
    ),
  ],
  buildings: [
    ...CAMP.map(([type, x, y]): ScenarioBuilding => ({ type, faction: 'blue', ...place(x, y) })),
    ...GARDEN.map(([type, x, y]): ScenarioBuilding => ({ type, faction: 'green', ...place(x, y) })),
  ],
};
