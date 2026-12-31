import type { TilePosition } from '../map/map-data';
import { CITY_PLACES, SHOCK_TREATMENT_MAP } from '../map/shock-treatment-map';
import { OFFICE_GUARDS, WAY_GUARDS } from '../story/shock-treatment';
import { type BuildingType, VALUES } from '../values';
import { canMakeInWar, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START: TilePosition = { x: 44, y: 9 };

const { start, earlyRaid, flareRaid, guards } = VALUES.shockTreatment;
/** How many of the places for fuel plants have one: just enough, so that the radar stops with the first that is lost. */
const FUEL_PLANTS = 4;

const at = (type: BuildingType, { x, y }: TilePosition): [BuildingType, number, number] => [
  type,
  x,
  y,
];
const turretsOf = (side: 'west' | 'east') =>
  CITY_PLACES.ways
    .filter((way) => way.side === side)
    .flatMap(({ turrets }) => turrets.map((place) => at('gunTurret', place)));

/** Each way into the city, with its gun turrets and guards on the street behind them. */
const WAYS: readonly Garrison[] = [
  {
    name: WAY_GUARDS.west,
    middle: { x: 36, y: 95 },
    range: guards,
    buildings: turretsOf('west'),
    guards: [
      ['augmentedTrooper', 31, 94],
      ['augmentedTrooper', 34, 94],
      ['augmentedTrooper', 37, 94],
      ['rocketInfantry', 36, 95],
      ['tamedBeast', 33, 95],
      ['tamedBeast', 39, 94],
      ['mainTank', 35, 93],
      ['mainTank', 38, 95],
    ],
  },
  {
    name: WAY_GUARDS.east,
    middle: { x: 52, y: 95 },
    range: guards,
    buildings: turretsOf('east'),
    guards: [
      ['augmentedTrooper', 50, 94],
      ['augmentedTrooper', 53, 94],
      ['augmentedTrooper', 57, 94],
      ['rocketInfantry', 52, 95],
      ['tamedBeast', 55, 95],
      ['tamedBeast', 48, 94],
      ['mainTank', 51, 93],
      ['mainTank', 54, 95],
    ],
  },
];

/** The middle of the city, with everything that isn't at a way in. All of it is within the chase limit (D-23.5). */
const OFFICE: Garrison = {
  name: OFFICE_GUARDS,
  middle: { x: 44, y: 109 },
  range: guards,
  buildings: [
    at('headOffice', CITY_PLACES.headOffice),
    ...CITY_PLACES.fuelPlants.slice(0, FUEL_PLANTS).map((place) => at('fuelPlant', place)),
    at('barracks', CITY_PLACES.barracks),
    at('vehicleFactory', CITY_PLACES.vehicleFactory),
    at('geneClinic', CITY_PLACES.geneClinic),
    at('radar', CITY_PLACES.radar),
    ...CITY_PLACES.officeTurrets.map((place) => at('gunTurret', place)),
  ],
  guards: [
    ['augmentedTrooper', 41, 103],
    ['augmentedTrooper', 46, 103],
    ['augmentedTrooper', 40, 110],
    ['augmentedTrooper', 47, 110],
    ['rocketInfantry', 43, 103],
    ['rocketInfantry', 45, 111],
    ['tamedBeast', 38, 106],
    ['tamedBeast', 49, 106],
    ['tamedBeast', 43, 111],
    ['mainTank', 37, 103],
    ['mainTank', 50, 103],
    ['chimera', 44, 102],
  ],
};

const held = heldBy([...WAYS, OFFICE], START, 'green');

/**
 * Shock treatment, mission 9 of the Hartmann-Valois campaign on one way through it (REQ-WAR-012). To play it
 * outside the campaign, start it from the list of `?test`.
 */
export const SHOCK_TREATMENT: Scenario = {
  name: 'shockTreatment',
  map: SHOCK_TREATMENT_MAP,
  story: 'shockTreatment',
  resources: start,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 0, dy: 2 },
    { type: 'mainTank', faction: 'blue', dx: -2, dy: 1 },
    { type: 'mainTank', faction: 'blue', dx: 2, dy: 1 },
    { type: 'mainTank', faction: 'blue', dx: 4, dy: 1 },
    { type: 'rifleInfantry', faction: 'blue', dx: -3, dy: -1 },
    { type: 'rifleInfantry', faction: 'blue', dx: 3, dy: -1 },
    { type: 'rocketInfantry', faction: 'blue', dx: -2, dy: -1 },
    { type: 'rocketInfantry', faction: 'blue', dx: 2, dy: -1 },
    { type: 'repairBot', faction: 'blue', dx: -4, dy: 1 },
    // They look north, where the player comes from.
    ...held.units.map((unit) => ({ ...unit, angle: -Math.PI / 2 })),
  ],
  buildings: held.buildings,
  guardGroups: held.guardGroups,
  flares: 'announced',
  flaresHurtUnits: true,
  radarCallsGuards: 'green',
  canMake: canMakeInWar,
  sends: { greatFlares: { before: earlyRaid.units, each: flareRaid } },
};
