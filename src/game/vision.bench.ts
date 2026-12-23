import { expect, test } from 'vitest';
import * as buildings from './buildings/building';
import * as mission from './mission';
import * as stress from './scenarios/stress';
import * as vision from './vision';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { placeBuilding } = buildings;
const { createMission } = mission;
const { STRESS } = stress;
const { look, rememberBuildings } = vision;

/** The most milliseconds of a tick that vision may take: a tenth of the budget (NF-4.3). */
const VISION_BUDGET_MS = 0.5;

// Far worse than any tick of a mission, in which a unit crosses into another tile twice a
// second at most. What vision costs then is part of the ticks in `mission.bench.ts`.
test('vision when everyone moves at once', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  const { blueStart } = state.map;
  // For blue to remember, in sight of some that stand still.
  placeBuilding(state, 'barracks', 'red', blueStart.x + 3, blueStart.y + 15, { finished: true });
  let step = 1;
  const { latency } = await bench('80 units that all cross into another tile', () => {
    for (const unit of state.units) unit.x += step;
    step = -step;
    look(state);
    rememberBuildings(state);
  }).run({ iterations: 2000 });
  expect(state.units).toHaveLength(80);
  expect(state.vision.blue.remembered).toHaveLength(1);
  expect(latency.p99).toBeLessThan(VISION_BUDGET_MS);
});
