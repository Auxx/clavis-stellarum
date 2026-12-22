import { describe, expect, it } from 'vitest';
import { blockRect } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { placeBuilding } from './building';
import { createAtExit, defaultRally, exitTiles } from './exit';

const OPEN = Array.from({ length: 16 }, (_, y) =>
  y === 0 ? 'B' + '.'.repeat(23) : y === 15 ? '.'.repeat(23) + 'R' : '.'.repeat(24),
);

/** A finished vehicle factory at 10..12 × 5..7. */
function setUp(rows = OPEN) {
  const state = missionOn(...rows);
  const factory = placeBuilding(state, 'vehicleFactory', 'blue', 10, 5, { finished: true });
  return { state, factory };
}

describe('the exit of a building', () => {
  it('has every tile touching the building, from below the middle', () => {
    const { factory } = setUp();
    const tiles = exitTiles(factory);
    expect(tiles).toHaveLength(16);
    expect(tiles[0]).toEqual({ x: 11, y: 8 });
    expect(defaultRally(factory)).toEqual({ x: 11.5, y: 9.5 });
  });

  it('puts the unit below the middle of the building', () => {
    const { state, factory } = setUp();
    const unit = createAtExit(state, factory, 'mainTank');
    expect(unit).toMatchObject({ type: 'mainTank', faction: 'blue', x: 11.5, y: 8.5 });
    expect(state.units).toEqual([unit]);
  });

  it('takes another tile when a unit stands in the way', () => {
    const { state, factory } = setUp();
    createUnit(state, 'mainTank', 'red', 11.5, 8.5);
    const unit = createAtExit(state, factory, 'mainTank');
    expect(unit).toBeDefined();
    expect(unit).not.toMatchObject({ x: 11.5, y: 8.5 });
  });

  it('never uses rock', () => {
    const rows = OPEN.map((row, y) => (y === 8 ? row.slice(0, 9) + '#####' + row.slice(14) : row));
    const { state, factory } = setUp(rows);
    expect(createAtExit(state, factory, 'mainTank')?.y).toBeLessThan(8);
  });

  describe('beside a pocket that the building cuts off', () => {
    // A pocket of 3 × 2 tiles at 10..12 × 8..9, open only at the top, under the factory.
    const rows = OPEN.map((row, y) => {
      if (y === 8 || y === 9) return row.slice(0, 9) + '#...#' + row.slice(14);
      return y === 10 ? row.slice(0, 9) + '#####' + row.slice(14) : row;
    });

    it('puts the unit outside the pocket', () => {
      const { state, factory } = setUp(rows);
      expect(createAtExit(state, factory, 'mainTank')?.y).toBeLessThan(8);
    });

    it('makes nothing when only the pocket is free, until another tile is', () => {
      const { state, factory } = setUp(rows);
      const outside = exitTiles(factory).filter(({ y }) => y < 8);
      const blockers = outside.map(({ x, y }) =>
        createUnit(state, 'mainTank', 'red', x + 0.5, y + 0.5),
      );
      expect(createAtExit(state, factory, 'mainTank')).toBeUndefined();
      expect(state.units).toEqual(blockers);
      state.units = [];
      expect(createAtExit(state, factory, 'mainTank')?.y).toBeLessThan(8);
    });

    it('notices when the map changes', () => {
      const { state, factory } = setUp(rows);
      const first = createAtExit(state, factory, 'mainTank');
      if (!first) throw new Error('no unit');
      state.units = [];
      blockRect(state.blocked, {
        x: Math.floor(first.x),
        y: Math.floor(first.y),
        width: 1,
        height: 1,
      });
      const second = createAtExit(state, factory, 'mainTank');
      expect(second).toBeDefined();
      expect(second).not.toMatchObject({ x: first.x, y: first.y });
      expect(second?.y).toBeLessThan(8);
    });
  });
});
