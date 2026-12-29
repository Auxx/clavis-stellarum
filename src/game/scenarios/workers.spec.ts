import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import type { MissionEvent } from '../events';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { DEV_SCENARIOS } from './dev-scenarios';
import { WORKERS } from './workers';

describe('the workers scenario', () => {
  const create = () => createMission({ scenario: WORKERS, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[WORKERS.name]).toBe(WORKERS);
  });

  it('starts with every unit on free ground', () => {
    const state = create();
    for (const unit of state.units) expect(isOnFreeTile(state, unit), unit.type).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('has one group join and become safe, and one go back, by themselves', () => {
    const state = create();
    const [joins, , leaves] = state.units;
    const events: MissionEvent[] = [];
    runScenario(state, WORKERS, secondsToTicks(20), () => events.push(...state.events));
    // Back to the settlement, and not only to where it was left.
    expect(leaves?.x).toBeGreaterThan(15);
    const told = events.flatMap((event) =>
      event.type === 'workersWentOver' || event.type === 'workersSafe'
        ? [{ type: event.type, id: event.id, faction: event.faction }]
        : [],
    );
    expect(told).toEqual([
      { type: 'workersWentOver', id: joins?.id, faction: 'blue' },
      { type: 'workersWentOver', id: leaves?.id, faction: 'green' },
      { type: 'workersSafe', id: joins?.id, faction: 'blue' },
    ]);
  });
});
