import { describe, expect, it } from 'vitest';
import { distanceToBuilding } from '../buildings/building';
import { radarWorks } from '../buildings/radar';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { DEV_SCENARIOS } from './dev-scenarios';
import { RADAR } from './radar';

describe('the radar scenario (REQ-RAD-003)', () => {
  it('is a development scenario with a radar that works from the start', () => {
    expect(DEV_SCENARIOS['radar']).toBe(RADAR);
    expect(radarWorks(createMission({ scenario: RADAR, seed: 1 }), 'blue')).toBe(true);
  });

  it('keeps the units out of the buildings', () => {
    const { units, buildings } = createMission({ scenario: RADAR, seed: 1 });
    for (const unit of units) {
      for (const building of buildings) {
        const what = `${unit.type} in ${building.type}`;
        expect(distanceToBuilding(building, unit), what).toBeGreaterThan(0);
      }
    }
  });

  it('goes on', () => {
    const state = createMission({ scenario: RADAR, seed: 1 });
    runScenario(state, RADAR, 600);
    expect(state.result).toBeUndefined();
  });
});
