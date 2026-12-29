import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { isDark } from '../combat/shields';
import { overchargeRefusal } from '../economy/overcharge';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { SHIELDS } from './shields';

describe('the shields scenario', () => {
  const create = () => createMission({ scenario: SHIELDS, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[SHIELDS.name]).toBe(SHIELDS);
  });

  it('starts with units under a shield, and a carrier that nobody fires at', () => {
    const state = create();
    const [first, second] = state.units.filter(({ shield }) => shield);
    if (!first || !second) throw new Error('two carriers are missing');
    const { reach } = VALUES.shields;
    const under = state.units.filter(
      (unit) => unit.faction === 'blue' && Math.hypot(unit.x - first.x, unit.y - first.y) <= reach,
    );
    expect(under.length).toBeGreaterThanOrEqual(5);
    expect(under).not.toContain(second);
    expect(deepestOverlap(state.units)).toBe(0);
    runScenario(state, SHIELDS, secondsToTicks(20));
    expect(second.shield?.hitTick).toBeNull();
  });

  it('uses up the shield, and brings it back, again and again, while nobody falls', () => {
    const state = create();
    const count = state.units.length + state.buildings.length;
    const changes: { dark: boolean; at: number }[] = [];
    let dark = false;
    runScenario(state, SHIELDS, secondsToTicks(100), () => {
      const { shield } = state.units[0] ?? {};
      if (!shield || isDark(shield) === dark) return;
      dark = !dark;
      changes.push({ dark, at: state.tick });
    });
    expect(changes.map((change) => change.dark).slice(0, 4)).toEqual([true, false, true, false]);
    // Soon enough to be looked at without waiting.
    expect(changes[0]?.at).toBeLessThan(secondsToTicks(15));
    expect(state.units.length + state.buildings.length).toBe(count);
  });

  it('has a full bank, to try an overcharge', () => {
    const state = create();
    const bank = state.buildings.find(({ type }) => type === 'capacitorBank');
    expect(bank && overchargeRefusal(state, bank)).toBeNull();
  });
});
