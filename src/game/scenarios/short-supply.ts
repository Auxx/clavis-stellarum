import { HARVESTED_FIELDS, REFUGE, SHINSEI_CAMP, SHORT_SUPPLY_MAP } from '../map/short-supply-map';
import type { TilePosition } from '../map/map-data';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { guardsOfRefinery, PATROLS } from '../story/short-supply';
import { VALUES } from '../values';
import { canMakeInWar, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 8, y: 56 };
const fromStart = ({ x, y }: TilePosition) => ({ dx: x - START.x, dy: y - START.y });

const { start, raids, refineryGuards, patrol, campGuards } = VALUES.shortSupply;

/** What stands at each refinery beside it, from the weakest to the strongest (AC-WAR-008.2). */
const AT_REFINERIES: Readonly<
  Record<(typeof HARVESTED_FIELDS)[number]['name'], Pick<Garrison, 'buildings' | 'guards'>>
> = {
  first: {
    buildings: [
      ['gunTurret', 48, 16],
      ['gunTurret', 48, 22],
    ],
    guards: [
      ['augmentedTrooper', 47, 15],
      ['augmentedTrooper', 47, 22],
      ['tamedBeast', 49, 23],
      ['mainTank', 51, 22],
    ],
  },
  second: {
    buildings: [
      ['gunTurret', 67, 60],
      ['gunTurret', 71, 61],
      ['gunTurret', 68, 66],
    ],
    guards: [
      ['augmentedTrooper', 68, 59],
      ['augmentedTrooper', 67, 67],
      ['rocketInfantry', 69, 61],
      ['tamedBeast', 69, 68],
      ['tamedBeast', 71, 66],
      ['mainTank', 72, 64],
    ],
  },
  third: {
    buildings: [
      ['gunTurret', 93, 12],
      ['gunTurret', 97, 13],
      ['gunTurret', 94, 18],
    ],
    guards: [
      ['augmentedTrooper', 94, 11],
      ['augmentedTrooper', 93, 19],
      ['augmentedTrooper', 95, 20],
      ['rocketInfantry', 95, 13],
      ['tamedBeast', 97, 20],
      ['tamedBeast', 98, 13],
      ['mainTank', 97, 18],
      ['mainTank', 98, 16],
    ],
  },
};

/** The way of each patrol, round the ground that the harvesters cross between field and refinery (AC-WAR-008.6). */
const PATROL_WAYS = [
  [
    { x: 60, y: 59 },
    { x: 65, y: 59 },
    { x: 65, y: 69 },
    { x: 60, y: 69 },
  ],
  [
    { x: 86, y: 11 },
    { x: 91, y: 11 },
    { x: 91, y: 21 },
    { x: 86, y: 21 },
  ],
] as const satisfies readonly (readonly TilePosition[])[];

const PATROL_GROUPS = PATROL_WAYS.map((way, index): Garrison => {
  const [first] = way;
  return {
    name: PATROLS[index] as string,
    middle: first,
    range: patrol,
    buildings: [],
    guards: [
      ['augmentedTrooper', first.x, first.y],
      ['tamedBeast', first.x + 2, first.y],
      ['tamedBeast', first.x + 1, first.y + 1],
    ],
    way,
  };
});

/** Shinsei's camp, with open ground in the middle for the harvesters that flee to it. */
const CAMP: Garrison = {
  name: CAMP_GUARDS,
  middle: SHINSEI_CAMP,
  range: campGuards,
  buildings: [
    ['campCentre', 112, 41],
    ['fuelPlant', 116, 40],
    ['fuelPlant', 117, 44],
    ['fuelPlant', 115, 48],
    ['fuelPlant', 111, 37],
    ['barracks', 106, 39],
    ['vehicleFactory', 110, 50],
    ['gunTurret', 99, 43],
    ['gunTurret', 99, 50],
  ],
  guards: [
    ['augmentedTrooper', 101, 42],
    ['augmentedTrooper', 101, 47],
    ['augmentedTrooper', 102, 52],
    ['rocketInfantry', 102, 44],
    ['rocketInfantry', 102, 49],
    ['tamedBeast', 100, 45],
    ['tamedBeast', 100, 48],
    ['mainTank', 103, 41],
    ['mainTank', 104, 53],
  ],
};

const held = heldBy(
  [
    ...HARVESTED_FIELDS.map(({ name, refinery }): Garrison => ({
      name: guardsOfRefinery({ name }),
      middle: refinery,
      range: refineryGuards,
      buildings: [['substrateRefinery', refinery.x, refinery.y], ...AT_REFINERIES[name].buildings],
      guards: AT_REFINERIES[name].guards,
    })),
    ...PATROL_GROUPS,
    CAMP,
  ],
  START,
  'green',
);

/**
 * Short supply, mission 8 of the Hartmann-Valois campaign on one way through it (REQ-WAR-008). To play it
 * outside the campaign, start it from the list of `?test`.
 */
export const SHORT_SUPPLY: Scenario = {
  name: 'shortSupply',
  map: SHORT_SUPPLY_MAP,
  story: 'shortSupply',
  resources: start,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
    { type: 'mainTank', faction: 'blue', dx: 1, dy: -3 },
    { type: 'mainTank', faction: 'blue', dx: 3, dy: -2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 2 },
    { type: 'rocketInfantry', faction: 'blue', dx: -1, dy: -2 },
    { type: 'repairBot', faction: 'blue', dx: -2, dy: 0 },
    ...HARVESTED_FIELDS.flatMap(({ harvesters }) =>
      harvesters.map((at) => ({ type: 'harvester', faction: 'green', ...fromStart(at) }) as const),
    ),
    ...held.units,
  ],
  buildings: held.buildings,
  guardGroups: held.guardGroups,
  opponentHarvests: { faction: 'green', refuge: fromStart(REFUGE) },
  // They only cut fuel, this far from the hot side (AC-WAR-008.2).
  flares: 'announced',
  harvestingDrawsPacks: true,
  canMake: canMakeInWar,
  sends: { raid: raids[2], raidShrinks: true },
};
