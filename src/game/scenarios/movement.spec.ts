import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { createMission } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { UNIT_TYPES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { MOVEMENT } from './movement';

describe('the movement scenario', () => {
  const create = () => createMission({ scenario: MOVEMENT, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(MOVEMENT.name).toBe('movement');
    expect(DEV_SCENARIOS[MOVEMENT.name]).toBe(MOVEMENT);
  });

  it('has one unit of each type for blue, on free ground, and no enemies', () => {
    const state = create();
    expect(state.units.map(({ type }) => type).sort()).toEqual([...UNIT_TYPES].sort());
    for (const { faction } of [...state.units, ...state.buildings]) expect(faction).toBe('blue');
    for (const unit of state.units) expect(isOnFreeTile(state, unit)).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('has a way one tile wide between the buildings, which every unit can get to', () => {
    const state = create();
    const lane = { x: 9, y: 7 };
    expect(isBlocked(state.blocked, lane.x - 1, lane.y)).toBe(true);
    expect(isBlocked(state.blocked, lane.x + 1, lane.y)).toBe(true);
    for (const { x, y } of state.units) {
      const start = { x: Math.floor(x), y: Math.floor(y) };
      expect(findPath(state.blocked, start, lane).at(-1)).toEqual(lane);
    }
  });

  it('keeps the harvester at work', () => {
    const state = create();
    const before = state.resources.blue.substrate;
    runTicks(state, secondsToTicks(90));
    expect(state.resources.blue.substrate).toBeGreaterThan(before);
    expect(state.result).toBeUndefined();
  });
});
