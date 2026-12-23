import type { BuildingType } from '../values';
import type { Scenario, ScenarioBuilding } from './scenario';
import { TEST_MISSION } from './test-mission';

/** Blue's camp, from the top-left tile of each building, in tiles from `B`. */
const BLUE_BUILDINGS: [BuildingType, number, number][] = [
  ['campCentre', 7, 3],
  ['substrateRefinery', 5, 7],
  ['fuelPlant', 11, 4],
];

/**
 * A development scenario for trying raids: the test mission, but blue starts with a finished
 * camp in place of its mobile camp, so that raids have a target from the start. Start it with
 * `?scenario=raids&debug`, to send raids from the debug panel. It isn't part of a player's
 * path.
 */
export const RAIDS: Scenario = {
  name: 'raids',
  map: TEST_MISSION.map,
  units: TEST_MISSION.units.filter(({ type }) => type !== 'mobileCamp'),
  buildings: [
    ...(TEST_MISSION.buildings ?? []),
    ...BLUE_BUILDINGS.map(([type, dx, dy]): ScenarioBuilding => ({
      type,
      faction: 'blue',
      dx,
      dy,
    })),
  ],
  // The test mission's, which this camp has from the start.
  raidTargets: [{ building: 'substrateRefinery' }],
};
