import type { Faction } from '../faction';
import type { Anchor, Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** So many tanks that what they stand by falls within seconds, as the browser tests wait for it. */
function tanks(faction: Faction, columns: readonly number[], from: Anchor): ScenarioUnit[] {
  return columns.flatMap((dx) =>
    [-2, -1, 0, 1, 2].map((dy) => ({ type: 'mainTank' as const, faction, dx, dy, from })),
  );
}

/**
 * A development scenario that is won within seconds: blue tanks stand around red's camp
 * centre, which has no guards. Start it with `?scenario=ending-won`, to see the result
 * screen (REQ-MIS-003). It isn't part of a player's path.
 */
export const ENDING_WON: Scenario = {
  name: 'ending-won',
  map: TEST_MISSION.map,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    ...tanks('blue', [-4, -3, 3, 4], 'red'),
  ],
  buildings: [{ type: 'campCentre', faction: 'red', dx: -1, dy: -1, from: 'red' }],
};

/**
 * A development scenario that is lost within seconds: red tanks stand by blue's mobile
 * camp. Start it with `?scenario=ending-lost`. It isn't part of a player's path.
 */
export const ENDING_LOST: Scenario = {
  name: 'ending-lost',
  map: TEST_MISSION.map,
  units: [{ type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 }, ...tanks('red', [3], 'blue')],
  buildings: [{ type: 'campCentre', faction: 'red', dx: -1, dy: -1, from: 'red' }],
};
