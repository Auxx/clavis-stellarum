import type { MapDefinition } from '../map/load-map';
import { cityGoals, lostBeforeFall } from '../story/city-falls';
import { type GardenWay, gardensGoal, gardenTriggers } from '../story/gardens';
import { SCRIPTS } from '../story/script';
import { type BuildingType, type Mutation, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioGuardGroup, ScenarioUnit } from './scenario';

const WIDTH = 40;
const HEIGHT = 96;
const START = { x: 20, y: 86 };

/** The middles of the two gardens and of the city, by tile, from the player's side to the city. */
const MIDDLES = { first: { x: 20, y: 62 }, second: { x: 20, y: 37 }, city: { x: 20, y: 12 } };

/** A nest on each side of each garden. */
const nestsOf = ({ y }: { y: number }) => [
  { x: 2, y },
  { x: WIDTH - 3, y },
];
const NESTS = [MIDDLES.first, MIDDLES.second].flatMap(nestsOf);

/** The top rows of the bands of thicket between the places, each three rows high. */
const BANDS = [24, 49, 74];
/** The first and last column of each of the two ways through a band. */
const WAYS = [
  [6, 11],
  [28, 33],
] as const;

const MAP: MapDefinition = {
  name: 'Gardens',
  jungle: true,
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      // Only there because every map has a place for red.
      if (x === 2 && y === HEIGHT - 3) return 'R';
      if (NESTS.some((nest) => nest.x === x && nest.y === y)) return 'n';
      const inBand = BANDS.some((top) => y >= top && y < top + 3);
      return inBand && !WAYS.some(([from, to]) => x >= from && x <= to) ? 't' : '.';
    }).join(''),
  ),
};

const WAY: GardenWay = {
  faction: 'green',
  gardens: [
    { name: 'first', nests: nestsOf(MIDDLES.first) },
    { name: 'second', nests: nestsOf(MIDDLES.second) },
  ],
  last: 'city',
};

/** The player's units, by tile. */
const OWN: readonly [UnitType, number, number][] = [
  ['mobileCamp', 17, 87],
  ['mobileCamp', 23, 87],
  ['mainTank', 18, 83],
  ['mainTank', 20, 83],
  ['mainTank', 22, 83],
  ['rifleInfantry', 16, 84],
  ['rifleInfantry', 24, 84],
  ['rocketInfantry', 20, 85],
  ['repairBot', 18, 89],
  ['repairBot', 22, 89],
  ['artillery', 20, 90],
];

/**
 * Shinsei's buildings, by tile. All have their fuel from the plants in the city. The turrets don't reach the
 * middle of the first garden, where a camp can be deployed.
 */
const SHINSEI: readonly [BuildingType, number, number][] = [
  ['geneClinic', 23, 56],
  ['gunTurret', 12, 54],
  ['geneClinic', 23, 31],
  ['gunTurret', 13, 31],
  ['gunTurret', 27, 34],
  ['headOffice', 18, 5],
  ['geneClinic', 24, 9],
  ['gunTurret', 13, 13],
  ['gunTurret', 27, 14],
  ['fuelPlant', 11, 4],
  ['fuelPlant', 14, 4],
  ['fuelPlant', 23, 4],
  ['fuelPlant', 26, 4],
];

/** Each place's guards, by tile, with the mutations that its living ones have (AC-WAR-013.7). */
const GUARDS: readonly {
  name: keyof typeof MIDDLES;
  mutations: readonly Mutation[];
  units: readonly [UnitType, number, number][];
}[] = [
  {
    name: 'first',
    mutations: [],
    units: [
      ['augmentedTrooper', 18, 57],
      ['augmentedTrooper', 20, 57],
      ['tamedBeast', 17, 59],
      ['mainTank', 15, 57],
    ],
  },
  {
    name: 'second',
    mutations: ['thickSkin'],
    units: [
      ['augmentedTrooper', 18, 33],
      ['augmentedTrooper', 20, 33],
      ['rocketInfantry', 22, 34],
      ['tamedBeast', 17, 35],
      ['mainTank', 15, 34],
    ],
  },
  {
    name: 'city',
    mutations: ['thickSkin', 'strongMuscles'],
    units: [
      ['augmentedTrooper', 18, 14],
      ['augmentedTrooper', 22, 14],
      ['rocketInfantry', 20, 15],
      ['tamedBeast', 17, 16],
      ['mainTank', 24, 15],
    ],
  },
];

/** The units of Shinsei's that mutate. */
const LIVING: readonly UnitType[] = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast'];

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

SCRIPTS['gardens'] = {
  goals: cityGoals('green', [[gardensGoal(WAY)]]),
  lost: lostBeforeFall('green'),
  triggers: gardenTriggers(WAY),
};

/**
 * A development scenario to try gardens that are taken (REQ-WAR-013): two of them and Shinsei's city, with
 * guards who fall back and packs that come for a camp. Start it from the list of `?test`. It isn't part of a
 * player's path.
 */
export const GARDENS: Scenario = {
  name: 'gardens',
  map: MAP,
  flares: 'announced',
  story: 'gardens',
  goalTexts: {
    gardensTaken: 'Take the two gardens',
    headOfficeDestroyed: 'Destroy the head office',
    ruinsSearched: 'Search the ruins of the head office',
  },
  guardGroups: GUARDS.map(({ name }): ScenarioGuardGroup => ({
    name,
    faction: 'green',
    ...place(MIDDLES[name].x, MIDDLES[name].y),
    ...VALUES.throughTheGardens.guards,
  })),
  units: [
    ...OWN.map(([type, x, y]): ScenarioUnit => ({ type, faction: 'blue', ...place(x, y) })),
    ...GUARDS.flatMap(({ name, mutations, units }) =>
      units.map(([type, x, y]): ScenarioUnit => ({
        type,
        faction: 'green',
        ...place(x, y),
        guard: name,
        ...(LIVING.includes(type) && { mutations }),
      })),
    ),
  ],
  buildings: SHINSEI.map(([type, x, y]): ScenarioBuilding => ({
    type,
    faction: 'green',
    ...place(x, y),
  })),
};
