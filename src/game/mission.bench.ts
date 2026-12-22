import { expect, test } from 'vitest';
import * as mission from './mission';
import * as stress from './scenarios/stress';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createMission, tick } = mission;
const { STRESS } = stress;

/**
 * The most milliseconds a tick of the stress scenario may take in Node on the reference
 * desktop (NF-4.3). Change both together.
 */
const TICK_BUDGET_MS = 5;

test('a mission under full load', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  let commands = STRESS.script?.(state) ?? [];

  // Long enough for each group to turn round several times, which is when 20 paths are
  // searched. The scenario's script is measured too, but does next to nothing.
  const { latency } = await bench('a tick of the stress scenario', () => {
    tick(state, commands);
    commands = STRESS.script?.(state) ?? [];
  }).run({ iterations: 4000 });
  expect(state.units).toHaveLength(80);
  // Not the slowest tick of all, which may only have been interrupted.
  expect(latency.p99).toBeLessThan(TICK_BUDGET_MS);
});
