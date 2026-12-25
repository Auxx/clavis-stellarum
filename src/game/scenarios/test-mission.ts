import { type BuildingType, type UnitType, VALUES } from '../values';
import { TEST_MAP } from '../map/test-map';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

/**
 * Red's camp, from the top-left tile of each building, in tiles from `R`. Red's units
 * are placed from `R` as blue's are from `B`, so the camp keeps its shape if the map
 * moves `R`. The camp centre is on `R`. The fuel plants are on the far side, by the
 * edge of the map. The two routes reach the camp from the north and the south, so a gun
 * turret stands in the way of each, and the third watches the west side between them.
 */
const RED_BUILDINGS: [BuildingType, number, number][] = [
  ['campCentre', -1, -1],
  ['fuelPlant', 3, -2],
  ['fuelPlant', 3, 1],
  ['barracks', -1, -4],
  ['vehicleFactory', -1, 3],
  ['gunTurret', -2, -6],
  ['gunTurret', -2, 6],
  ['gunTurret', -6, 0],
];

/** Red's guards and their posts, in tiles from `R`: on the west side, which is open to both routes. */
const RED_GUARDS: [UnitType, number, number][] = [
  ['mainTank', -5, -3],
  ['mainTank', -5, 3],
  ['rifleInfantry', -4, -1],
  ['rifleInfantry', -4, 1],
  ['rocketInfantry', -3, -4],
  ['rocketInfantry', -3, 4],
];

/**
 * The test mission (AC-MIS-001.1): blue starts on the test map with a mobile camp and a
 * small force, and red with a finished camp and its guards (AC-MIS-001.2, 001.3).
 */
export const TEST_MISSION: Scenario = {
  name: 'test-mission',
  goal: 'practiceBattle',
  map: TEST_MAP,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 1 },
    { type: 'mainTank', faction: 'blue', dx: 0, dy: 2 },
    ...RED_GUARDS.map(([type, dx, dy]): ScenarioUnit => ({
      type,
      faction: 'red',
      dx,
      dy,
      from: 'red',
      guard: 'camp',
    })),
  ],
  // Round the middle of the camp centre, which is on `R`.
  guardGroups: [{ name: 'camp', dx: 0, dy: 0, from: 'red', ...VALUES.guards }],
  // It comes with the first harvester, so raids leave the player time to set up a camp.
  raidTargets: [{ building: 'substrateRefinery' }],
  buildings: RED_BUILDINGS.map(([type, dx, dy]): ScenarioBuilding => ({
    type,
    faction: 'red',
    dx,
    dy,
    from: 'red',
  })),
};
