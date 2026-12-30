import { describe, expect, it } from 'vitest';
import { distanceToBuilding } from '../buildings/building';
import { radarWorks } from '../buildings/radar';
import { factionFuel } from '../economy/fuel';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { RADAR_GUARDS } from './radar-guards';

const start = () => createMission({ scenario: RADAR_GUARDS, seed: 1 });

describe('the scenario of the radar that calls guards (REQ-RAD-005)', () => {
  it('is in the list of play tests', () => {
    expect(DEV_SCENARIOS['radarGuards']).toBe(RADAR_GUARDS);
  });

  it("has Shinsei's radar, which works until one plant is lost", () => {
    const state = start();
    expect(RADAR_GUARDS.radarCallsGuards).toBe('green');
    expect(radarWorks(state, 'green')).toBe(true);
    const { production, need } = factionFuel(state, 'green');
    expect(production - VALUES.buildings.fuelPlant.fuelProduced).toBeLessThan(need);
  });

  it('has two groups that help each other, and one too far from the first', () => {
    const [first, second, third] = start().guardGroups;
    if (!first || !second || !third) throw new Error('there are not three groups');
    const apart = (a: typeof first, b: typeof first) => Math.hypot(a.x - b.x, a.y - b.y);
    expect(apart(first, second)).toBeLessThanOrEqual(VALUES.guardCalls.range);
    expect(apart(first, third)).toBeGreaterThan(VALUES.guardCalls.range);
  });

  it('gives the player artillery, a repair bot to hijack the radar with, and fuel for it, but no radar', () => {
    const state = start();
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own).toEqual(expect.arrayContaining(['artillery', 'repairBot', 'mainTank']));
    expect(state.buildings.some((one) => one.type === 'radar' && one.faction === 'blue')).toBe(
      false,
    );
    const { production, need } = factionFuel(state, 'blue');
    expect(production - need).toBeGreaterThanOrEqual(VALUES.buildings.radar.fuelNeeded);
  });

  it('keeps the units out of the buildings, and waits for the player', () => {
    const state = start();
    for (const unit of state.units) {
      for (const building of state.buildings) {
        const what = `${unit.type} in ${building.type}`;
        expect(distanceToBuilding(building, unit), what).toBeGreaterThan(0);
      }
    }
    runScenario(state, RADAR_GUARDS, 600);
    expect(state.result).toBeUndefined();
    expect(state.guardGroups.every(({ targetIds }) => targetIds.length === 0)).toBe(true);
  });
});
