import { describe, expect, it } from 'vitest';
import { tick } from '../mission';
import { deepestOverlap, isOnFreeTile, missionOn, runUntilStill } from '../testing/units';
import { UNIT_TYPES } from '../values';
import { orderMove } from './order-move';
import { createUnit } from './unit';

const OPEN = [
  'B...................',
  ...Array<string>(14).fill('....................'),
  '...................R',
];

describe('orderMove', () => {
  it('spreads 8 units round the point, with none overlapping (AC-UNT-003.3)', () => {
    const state = missionOn(...OPEN);
    for (let i = 0; i < 8; i++) {
      const type = UNIT_TYPES[i % UNIT_TYPES.length] as (typeof UNIT_TYPES)[number];
      createUnit(state, type, 'blue', 1.5 + (i % 2) * 1.5, 2 + Math.floor(i / 2) * 1.5);
    }
    orderMove(
      state,
      state.units.map(({ id }) => id),
      13.2,
      8.3,
    );
    runUntilStill(state, 800);
    expect(deepestOverlap(state.units)).toBeLessThan(0.01);
    for (const unit of state.units) {
      expect(Math.hypot(unit.x - 13.2, unit.y - 8.3)).toBeLessThan(3);
    }
    const middle = Math.min(...state.units.map((u) => Math.hypot(u.x - 13.2, u.y - 8.3)));
    expect(middle).toBeLessThan(0.1);
  });

  it('gives every unit a place on free ground, on the near side of rock', () => {
    const state = missionOn(
      'B.....#....',
      '......#....',
      '......#....',
      '......#....',
      '......#...R',
    );
    for (let i = 0; i < 5; i++) createUnit(state, 'rifleInfantry', 'blue', 0.5, 0.5 + i);
    orderMove(
      state,
      state.units.map(({ id }) => id),
      5.5,
      2.5,
    );
    runUntilStill(state, 400);
    expect(deepestOverlap(state.units)).toBeLessThan(0.01);
    for (const unit of state.units) {
      expect(isOnFreeTile(state, unit)).toBe(true);
      expect(unit.x).toBeLessThan(6);
    }
  });

  it('sends each unit as near as it can get, whatever the others can reach', () => {
    const state = missionOn(
      'B..................R',
      '..........###.......',
      '..........#.#.......',
      '..........###.......',
      '....................',
    );
    const walledIn = createUnit(state, 'mainTank', 'blue', 11.5, 2.5);
    const free = [2.5, 4.5].map((y) => createUnit(state, 'mainTank', 'blue', 2.5, y));
    orderMove(state, [walledIn.id, ...free.map(({ id }) => id)], 16.5, 2.5);
    runUntilStill(state, 400);
    expect(walledIn).toMatchObject({ x: 11.5, y: 2.5 });
    for (const unit of free) expect(Math.hypot(unit.x - 16.5, unit.y - 2.5)).toBeLessThan(1.1);
  });

  it('keeps clear of units that already stand there', () => {
    const state = missionOn(...OPEN);
    const standing = createUnit(state, 'harvester', 'blue', 10.5, 8.5);
    const tank = createUnit(state, 'mainTank', 'blue', 3.5, 8.5);
    orderMove(state, [tank.id], 10.5, 8.5);
    runUntilStill(state, 400);
    expect(Math.hypot(standing.x - 10.5, standing.y - 8.5)).toBeLessThan(0.1);
    expect(deepestOverlap(state.units)).toBeLessThan(0.01);
  });

  it('replaces the order a unit had (AC-CTL-002.6)', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 3.5, 8.5);
    orderMove(state, [unit.id], 15.5, 8.5);
    tick(state);
    orderMove(state, [unit.id], 3.5, 3.5);
    runUntilStill(state, 400);
    expect(unit).toMatchObject({ x: 3.5, y: 3.5 });
  });

  it('ignores ids of units that are gone', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 3.5, 8.5);
    orderMove(state, [99], 5.5, 5.5);
    orderMove(state, [99, unit.id], 5.5, 5.5);
    expect(unit.order).toEqual({ type: 'move', x: 5.5, y: 5.5 });
  });

  it('takes a point off the map as the nearest place on it', () => {
    const state = missionOn(...OPEN);
    const unit = createUnit(state, 'mainTank', 'blue', 3.5, 8.5);
    orderMove(state, [unit.id], -4, 100);
    runUntilStill(state, 400);
    expect(Math.hypot(unit.x - 0.5, unit.y - 15.5)).toBeLessThan(0.2);
  });
});
