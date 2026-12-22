import { TEST_MAP } from '../map/test-map';
import type { Scenario } from './scenario';

/** The test mission (AC-MIS-001.1): blue starts on the test map with a mobile camp and a small force. */
export const TEST_MISSION: Scenario = {
  name: 'test-mission',
  map: TEST_MAP,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 1 },
    { type: 'mainTank', faction: 'blue', dx: 0, dy: 2 },
  ],
};
