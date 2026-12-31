import type { TilePosition } from '../map/map-data';
import {
  CITY_CORNER,
  CITY_PLACES,
  GARDEN_PLACES,
  type GardenPlace,
  THROUGH_THE_GARDENS_MAP,
} from '../map/through-the-gardens-map';
import { CITY_PARTS, type CityPart } from '../story/through-the-gardens';
import { type BuildingType, type Mutation, type UnitType, VALUES } from '../values';
import { canMakeInWar, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 24, y: 113 };

const { start, raids, guards, packs } = VALUES.throughTheGardens;
const [, , LARGEST_RAID] = raids;

/** The same mutations for whoever of the guards is alive (AC-WAR-013.7). */
const living = (...mutations: Mutation[]): NonNullable<Garrison['mutations']> => ({
  augmentedTrooper: mutations,
  rocketInfantry: mutations,
  tamedBeast: mutations,
});

/** What stands in each garden, from the weakest to the strongest. The clinic is on the side of the start, so that it is
 * often lost while guards are left, who then fall back. */
const IN_GARDENS: Readonly<
  Record<GardenPlace['name'], Pick<Garrison, 'buildings' | 'guards' | 'mutations'>>
> = {
  first: {
    buildings: [
      ['geneClinic', 57, 101],
      ['gunTurret', 53, 101],
      ['gunTurret', 63, 105],
      ['gunTurret', 60, 91],
    ],
    guards: [
      ['augmentedTrooper', 56, 100],
      ['augmentedTrooper', 60, 103],
      ['augmentedTrooper', 55, 98],
      ['rocketInfantry', 58, 103],
      ['mainTank', 61, 95],
      ['tamedBeast', 58, 96],
    ],
  },
  second: {
    buildings: [
      ['geneClinic', 25, 84],
      ['gunTurret', 32, 80],
      ['gunTurret', 25, 73],
      ['gunTurret', 17, 87],
    ],
    guards: [
      ['augmentedTrooper', 20, 84],
      ['augmentedTrooper', 29, 79],
      ['rocketInfantry', 26, 81],
      ['tamedBeast', 22, 82],
      ['tamedBeast', 28, 77],
      ['mainTank', 25, 77],
      ['mainTank', 28, 80],
    ],
    mutations: living('thickSkin'),
  },
  third: {
    buildings: [
      ['geneClinic', 60, 65],
      ['gunTurret', 53, 65],
      ['gunTurret', 60, 70],
      ['gunTurret', 65, 54],
      ['gunTurret', 66, 69],
      ['gunTurret', 59, 56],
    ],
    guards: [
      ['augmentedTrooper', 56, 64],
      ['augmentedTrooper', 57, 67],
      ['augmentedTrooper', 64, 67],
      ['rocketInfantry', 60, 63],
      ['tamedBeast', 58, 61],
      ['tamedBeast', 62, 65],
      ['mainTank', 61, 60],
      ['mainTank', 65, 65],
      ['mainTank', 63, 57],
    ],
    mutations: living('thickSkin', 'strongMuscles'),
  },
};

const inCity = ({ x, y }: TilePosition): TilePosition => ({
  x: CITY_CORNER.x + x,
  y: CITY_CORNER.y + y,
});
const guardsInCity = (
  ...list: readonly (readonly [UnitType, number, number])[]
): Garrison['guards'] =>
  list.map(([type, x, y]) => {
    const at = inCity({ x, y });
    return [type, at.x, at.y];
  });
const building = (type: BuildingType, { x, y }: TilePosition): [BuildingType, number, number] => [
  type,
  x,
  y,
];

const { headOffice, fuelPlants, barracks, vehicleFactory, geneClinic, radar, officeTurrets, ways } =
  CITY_PLACES;
/** The two gun turrets that are the nearest to a way in. */
const turretsAt = (side: 'west' | 'east') =>
  ways
    .filter((way) => way.side === side)
    .flatMap(({ turrets }) => turrets.slice(0, 2))
    .map((place) => building('gunTurret', place));

/** The three parts of the city, by the tiles of `CITY_PARTS`. Each building belongs to the nearest. */
const IN_CITY: Readonly<Record<CityPart, Pick<Garrison, 'buildings' | 'guards' | 'mutations'>>> = {
  cityWest: {
    buildings: [building('radar', radar), ...turretsAt('west')],
    guards: guardsInCity(
      ['augmentedTrooper', 10, 28],
      ['tamedBeast', 13, 28],
      ['mainTank', 12, 26],
    ),
    mutations: living('thickSkin', 'strongMuscles'),
  },
  cityEast: {
    buildings: turretsAt('east'),
    guards: guardsInCity(
      ['augmentedTrooper', 29, 28],
      ['tamedBeast', 26, 28],
      ['mainTank', 27, 27],
    ),
    mutations: living('thickSkin', 'strongMuscles'),
  },
  city: {
    buildings: [
      building('headOffice', headOffice),
      ...fuelPlants.map((place) => building('fuelPlant', place)),
      building('barracks', barracks),
      building('vehicleFactory', vehicleFactory),
      building('geneClinic', geneClinic),
      ...officeTurrets.map((place) => building('gunTurret', place)),
    ],
    guards: guardsInCity(
      ['augmentedTrooper', 16, 20],
      ['augmentedTrooper', 23, 20],
      ['rocketInfantry', 18, 20],
      ['tamedBeast', 14, 20],
      ['mainTank', 25, 20],
      ['chimera', 19, 21],
    ),
    mutations: {
      ...living('thickSkin', 'strongMuscles'),
      chimera: VALUES.chimeraMutations,
    },
  },
};

const held = heldBy(
  [
    ...GARDEN_PLACES.map(({ name, middle }): Garrison => ({
      name,
      middle,
      range: guards,
      ...IN_GARDENS[name],
    })),
    ...CITY_PARTS.map(({ name, middle }): Garrison => ({
      name,
      middle: inCity(middle),
      range: VALUES.shinseiCity.guards,
      ...IN_CITY[name],
    })),
  ],
  START,
  'green',
  // To the south, where the player comes from.
  Math.PI / 2,
);

/**
 * Through the gardens, one of the two missions 9 of the Hartmann-Valois campaign (REQ-WAR-013). To play it
 * outside the campaign, start it from the list of `?test`.
 */
export const THROUGH_THE_GARDENS: Scenario = {
  name: 'throughTheGardens',
  map: THROUGH_THE_GARDENS_MAP,
  story: 'throughTheGardens',
  resources: start,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 5, dy: -2 },
    { type: 'mainTank', faction: 'blue', dx: 3, dy: -3 },
    { type: 'mainTank', faction: 'blue', dx: 5, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 1, dy: -4 },
    { type: 'rifleInfantry', faction: 'blue', dx: 3, dy: 1 },
    { type: 'rocketInfantry', faction: 'blue', dx: 3, dy: -1 },
    { type: 'repairBot', faction: 'blue', dx: -2, dy: 1 },
    { type: 'repairBot', faction: 'blue', dx: -2, dy: 3 },
    // On two of the ways, with room to go round them (AC-WAR-013.9). Not where guards fall back or raids pass, who
    // would provoke them and be lost.
    { type: 'slab', faction: 'wildlife', dx: 18, dy: -14, angle: Math.PI },
    { type: 'slab', faction: 'wildlife', dx: 33, dy: -72, angle: Math.PI },
    ...held.units,
  ],
  buildings: held.buildings,
  guardGroups: held.guardGroups,
  radarCallsGuards: 'green',
  // They only cut fuel, this far from the hot side (AC-WAR-013.2).
  flares: 'announced',
  harvestingDrawsPacks: true,
  canMake: canMakeInWar,
  sends: { raid: LARGEST_RAID, raidVaries: true, gardenPacks: packs.sizes },
};
