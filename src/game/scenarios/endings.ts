import type { Scenario } from './scenario';
import { TEST_MISSION } from './test-mission';

/**
 * A development scenario that is won within seconds: two blue tanks stand at red's camp
 * centre, which has no guards. Start it with `?scenario=ending-won`, to see the result
 * screen (REQ-MIS-003). It isn't part of a player's path.
 */
export const ENDING_WON: Scenario = {
  name: 'ending-won',
  map: TEST_MISSION.map,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'mainTank', faction: 'blue', dx: -4, dy: -1, from: 'red' },
    { type: 'mainTank', faction: 'blue', dx: -4, dy: 1, from: 'red' },
  ],
  buildings: [{ type: 'campCentre', faction: 'red', dx: -1, dy: -1, from: 'red' }],
};

/**
 * A development scenario that is lost within seconds: two red tanks stand by blue's mobile
 * camp. Start it with `?scenario=ending-lost`. It isn't part of a player's path.
 */
export const ENDING_LOST: Scenario = {
  name: 'ending-lost',
  map: TEST_MISSION.map,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'mainTank', faction: 'red', dx: 3, dy: -1 },
    { type: 'mainTank', faction: 'red', dx: 3, dy: 1 },
  ],
  buildings: [{ type: 'campCentre', faction: 'red', dx: -1, dy: -1, from: 'red' }],
};
