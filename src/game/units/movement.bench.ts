import { test } from 'vitest';
import * as mission from '../mission';
import * as testMission from '../scenarios/test-mission';
import * as values from '../values';
import * as ordering from './order-move';
import * as units from './unit';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createMission, tick } = mission;
const { TEST_MISSION } = testMission;
const { UNIT_TYPES } = values;
const { orderMove } = ordering;
const { createUnit } = units;

test('movement', async ({ bench }) => {
  const state = createMission({ scenario: { ...TEST_MISSION, units: [] }, seed: 1 });
  for (let i = 0; i < 40; i++) {
    const type = UNIT_TYPES[i % UNIT_TYPES.length] ?? 'mainTank';
    createUnit(state, type, 'blue', 6.5 + (i % 8) * 1.3, 24.5 + Math.floor(i / 8) * 1.3);
  }
  const ids = state.units.map(({ id }) => id);
  let ticks = 0;

  // Sent back and forth, so that all are moving and new paths are searched as well.
  await bench('a tick with 40 units moving at once', () => {
    if (ticks++ % 200 === 0) orderMove(state, ids, ticks % 400 === 1 ? 50.5 : 10.5, 22.5);
    tick(state);
  }).run();
});
