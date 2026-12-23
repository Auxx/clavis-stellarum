import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import { createMission, tick } from '../mission';
import { ENDING_LOST, ENDING_WON } from './endings';

/** Runs the scenario until it ends, or for 5 seconds: every browser test of the result waits for it. */
function play(scenario: typeof ENDING_WON) {
  const state = createMission({ scenario, seed: 1 });
  for (let i = 0; i < TICK_RATE * 5 && !state.result; i++) tick(state);
  return state;
}

describe('the ending scenarios', () => {
  it('is won within 5 seconds, by the tanks', () => {
    const state = play(ENDING_WON);
    expect(state.result?.outcome).toBe('won');
    expect(state.result?.unitsLost).toBe(0);
  });

  it('is lost within 5 seconds', () => {
    const state = play(ENDING_LOST);
    expect(state.result?.outcome).toBe('lost');
    expect(state.result?.unitsLost).toBe(1);
  });
});
