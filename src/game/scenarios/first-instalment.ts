import { FIRST_INSTALMENT_MAP, RIG_TILE } from '../map/first-instalment-map';
import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

/** Blue's start, `B` on the map, which places are measured from. */
const START = { x: 9, y: 21 };
/** Where the slab grazes, at the northern edge of the way. */
const SLAB = { x: 28, y: 16 };

/** El Mandato's camp behind the ridge, in tiles from `R`. */
const CAMP: [BuildingType, number, number][] = [
  ['campCentre', 0, 0],
  ['fuelPlant', 0, -5],
  ['fuelPlant', 6, -5],
  ['fuelPlant', 8, -5],
  ['substrateRefinery', 6, -2],
  ['barracks', 7, 1],
  ['barracks', 7, 5],
  ['vehicleFactory', -5, 0],
  ['vehicleFactory', 0, 5],
  ['gunTurret', -9, 3],
  ['gunTurret', 9, 3],
];

/** Rows of units on parade: the type, how many, and the first of the row, in tiles from `R`. */
const PARADE: [UnitType, number, number, number][] = [
  ['mainTank', 10, -19, 2],
  ['mainTank', 10, -19, 3],
  ['mainTank', 10, -19, 5],
  ['mainTank', 10, -19, 6],
  ['rifleInfantry', 6, -8, 5],
  ['rocketInfantry', 6, -8, 6],
];

const parade: ScenarioUnit[] = PARADE.flatMap(([type, count, dx, dy]) =>
  Array.from({ length: count }, (_, i): ScenarioUnit => {
    // They face the ridge.
    const place = { dx: dx + i, dy, from: 'red', angle: -Math.PI / 2 } as const;
    return { type, faction: 'red', bystander: true, ...place };
  }),
);

/**
 * Mission 2 of the Hartmann-Valois campaign, "First instalment" (REQ-TUT-003). To play it
 * outside the campaign, start it with `?scenario=first-instalment`.
 */
export const FIRST_INSTALMENT: Scenario = {
  name: 'first-instalment',
  map: FIRST_INSTALMENT_MAP,
  story: 'firstInstalment',
  units: [
    { type: 'scoutVehicle', faction: 'blue', dx: 2, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 1, dy: -1 },
    { type: 'rifleInfantry', faction: 'blue', dx: 1, dy: 1 },
    { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: -1 },
    { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: 1 },
    { type: 'repairBot', faction: 'blue', dx: -1, dy: 0 },
    { type: 'slab', faction: 'wildlife', dx: SLAB.x - START.x, dy: SLAB.y - START.y },
    ...parade,
  ],
  buildings: [
    {
      type: 'surveyRig',
      faction: 'blue',
      dx: RIG_TILE.x - START.x,
      dy: RIG_TILE.y - START.y,
      health: VALUES.firstInstalment.rigHealth,
    },
    ...CAMP.map(([type, dx, dy]): ScenarioBuilding => {
      return { type, faction: 'red', dx, dy, from: 'red' };
    }),
  ],
  flares: 'announced',
  flaresHurtUnits: true,
  canMake: { buildings: [], units: [] },
};
