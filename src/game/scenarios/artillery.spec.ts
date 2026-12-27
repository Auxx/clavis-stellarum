import { describe, expect, it } from 'vitest';
import { createMission } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import { ARTILLERY } from './artillery';
import { DEV_SCENARIOS } from './dev-scenarios';

describe('the artillery scenario', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[ARTILLERY.name]).toBe(ARTILLERY);
  });

  it('has shells in the air at once, and one of them hits several of the group', () => {
    const state = createMission({ scenario: ARTILLERY, seed: 1 });
    expect(deepestOverlap(state.units)).toBe(0);
    runTicks(state, 2);
    expect(state.shells.length).toBeGreaterThan(0);
    let most = 0;
    for (let i = 0; i < 30; i++) {
      runTicks(state, 1);
      for (const event of state.events) {
        if (event.type === 'shellLanded') most = Math.max(most, event.hitIds.length);
      }
    }
    expect(most).toBeGreaterThan(1);
  });
});
