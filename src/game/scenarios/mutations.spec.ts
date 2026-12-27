import { describe, expect, it } from 'vitest';
import { distanceToBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks } from '../clock';
import { createMission } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import { MUTATIONS, VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { MUTATIONS_SCENARIO } from './mutations';

const create = () => createMission({ scenario: MUTATIONS_SCENARIO, seed: 1 });

describe('the mutations scenario', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[MUTATIONS_SCENARIO.name]).toBe(MUTATIONS_SCENARIO);
    expect(MUTATIONS_SCENARIO.name).toBe('mutations');
  });

  it('shows troopers and tamed beasts without a mutation and with each one', () => {
    const state = create();
    for (const type of ['augmentedTrooper', 'tamedBeast'] as const) {
      const shown = state.units
        .filter((unit) => unit.type === type && unit.health >= VALUES.units[type].health)
        .map(({ living }) => living?.mutations.join());
      expect(new Set(shown)).toEqual(new Set(['', ...MUTATIONS]));
    }
  });

  it('has a clinic that works, with wounded units near it and away from it', () => {
    const state = create();
    const [clinic] = workingClinics(state);
    if (!clinic) throw new Error('no clinic');
    const hurt = state.units.filter(
      ({ type, faction, health }) => faction === 'green' && health < VALUES.units[type].health,
    );
    const isNear = hurt.map((unit) => distanceToBuilding(clinic, unit) <= VALUES.geneClinic.reach);
    expect(isNear).toContain(true);
    expect(isNear).toContain(false);
  });

  it('has all the wounded healing after a while, and nobody fighting', () => {
    const state = create();
    expect(deepestOverlap(state.units)).toBe(0);
    const places = state.units.map(({ x, y }) => [x, y]);
    runTicks(state, secondsToTicks(VALUES.living.rest) + 2);
    expect(state.units.filter(({ targetId }) => targetId !== null)).toEqual([]);
    expect(state.units.map(({ x, y }) => [x, y])).toEqual(places);
    expect(state.units.filter(({ living }) => living?.healing).length).toBeGreaterThan(1);
  });
});
