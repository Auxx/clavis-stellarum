import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { createMission } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import { checkMechs } from '../units/mech';
import { DEV_SCENARIOS } from './dev-scenarios';
import { MECHS } from './mechs';

describe('the mechs scenario', () => {
  const create = () => createMission({ scenario: MECHS, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[MECHS.name]).toBe(MECHS);
  });

  it('has three mechs for the player that can all deploy, and one deployed on each side', () => {
    const state = create();
    const mechs = state.units.filter(({ type }) => type === 'mech');
    const walking = mechs.filter(({ deployed }) => !deployed);
    expect(checkMechs(state, walking).map(({ fits }) => fits)).toEqual([true, true, true]);
    expect(walking.every(({ faction }) => faction === 'blue')).toBe(true);
    const deployed = mechs.filter((mech) => mech.deployed);
    expect(deployed.map(({ faction }) => faction)).toEqual(['blue', 'red']);
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('is quiet until the player does something', () => {
    const state = create();
    const count = state.units.length;
    runTicks(state, secondsToTicks(20));
    expect(state.units).toHaveLength(count);
    expect(state.units.every(({ targetId }) => targetId === null)).toBe(true);
    expect(state.result).toBeUndefined();
  });
});
