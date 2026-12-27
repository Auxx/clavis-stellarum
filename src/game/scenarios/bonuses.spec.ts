import { describe, expect, it } from 'vitest';
import { BONUSES } from '../bonuses';
import { secondsToTicks } from '../clock';
import { factionFuel } from '../economy/fuel';
import { overchargeRefusal } from '../economy/overcharge';
import { createMission, type MissionState, tick } from '../mission';
import { isOnFreeTile } from '../testing/units';
import { BONUSES_SCENARIO } from './bonuses';
import { DEV_SCENARIOS } from './dev-scenarios';

/** Runs the mission with its script, as the app does. */
function run(state: MissionState, ticks: number): void {
  for (let i = 0; i < ticks; i++) tick(state, BONUSES_SCENARIO.script?.(state) ?? []);
}

function start(): MissionState {
  return createMission({ scenario: BONUSES_SCENARIO, seed: 1 });
}

const squad = (state: MissionState, faction: 'blue' | 'red') =>
  state.units.find((unit) => unit.faction === faction && unit.type === 'rifleInfantry');

describe('the bonuses scenario', () => {
  it('is a development scenario, found by its name, with its units on free tiles', () => {
    expect(DEV_SCENARIOS['bonuses']).toBe(BONUSES_SCENARIO);
    const state = start();
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
  });

  it('has every bonus, for blue only', () => {
    const state = start();
    expect(state.bonuses).toEqual(BONUSES);
    expect(squad(state, 'blue')?.health).toBe(144);
    expect(squad(state, 'red')?.health).toBe(120);
  });

  it('trains a squad and lets an overcharge be started, to see both', () => {
    const state = start();
    const bank = state.buildings.find(({ type }) => type === 'capacitorBank');
    expect(bank).toMatchObject({ faction: 'blue', finished: true });
    expect(bank && overchargeRefusal(state, bank)).toBeNull();
    const before = state.units.length;
    run(state, secondsToTicks(9));
    expect(state.units.length).toBeGreaterThan(before);
    expect(factionFuel(state, 'blue').efficiency).toBe(1);
  });

  it('has a flare that soon hurts, and a factory that rises, without ending', () => {
    const state = start();
    // The flare starts after 25 seconds, so this is 10 seconds of it.
    run(state, secondsToTicks(35) - 1);
    expect(squad(state, 'blue')?.health).toBeCloseTo(134);
    expect(squad(state, 'red')?.health).toBeCloseTo(100);
    expect(state.buildings.every(({ finished }) => finished)).toBe(true);
    expect(state.result).toBeUndefined();
  });
});
