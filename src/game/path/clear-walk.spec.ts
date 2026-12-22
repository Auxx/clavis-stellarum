import { describe, expect, it } from 'vitest';
import { missionOn } from '../testing/units';
import { createRandom, nextFloat } from '../random';
import { isBlocked } from './blocked-grid';
import { isClearWalk } from './clear-walk';

describe('isClearWalk', () => {
  const { blocked } = missionOn('B....', '..#..', '....R');

  it('is clear when no blocked tile is on the line', () => {
    expect(isClearWalk(blocked, { x: 0.5, y: 0.5 }, { x: 4.5, y: 0.9 })).toBe(true);
    expect(isClearWalk(blocked, { x: 1.2, y: 1.7 }, { x: 1.2, y: 1.7 })).toBe(true);
  });

  it('starts from the exact position and not from the middle of the tile', () => {
    const goal = { x: 3.5, y: 2.5 };
    expect(isClearWalk(blocked, { x: 1.5, y: 2.5 }, goal)).toBe(true);
    expect(isClearWalk(blocked, { x: 0.5, y: 1.5 }, { x: 2.5, y: 2.5 })).toBe(true);
    expect(isClearWalk(blocked, { x: 1.9, y: 1.1 }, { x: 2.5, y: 2.5 })).toBe(false);
  });

  it('is not clear through the corner of a blocked tile', () => {
    expect(isClearWalk(blocked, { x: 1.5, y: 1.5 }, { x: 2.5, y: 0.5 })).toBe(false);
  });

  it('is not clear off the map', () => {
    expect(isClearWalk(blocked, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 })).toBe(false);
  });

  it('ignores the tile it starts on, so a unit can leave a blocked one', () => {
    expect(isClearWalk(blocked, { x: 2.5, y: 1.5 }, { x: 2.5, y: 0.5 })).toBe(true);
  });

  it('agrees with looking at many points along the line', () => {
    const { blocked: grid } = missionOn('B..#...', '.#...#.', '...#...', '#....#.', '..#...R');
    const random = createRandom(5);
    for (let i = 0; i < 2000; i++) {
      const from = { x: nextFloat(random) * 7, y: nextFloat(random) * 5 };
      const to = { x: nextFloat(random) * 7, y: nextFloat(random) * 5 };
      const start = [Math.floor(from.x), Math.floor(from.y)];
      let hits = 0;
      for (let step = 0; step <= 400; step++) {
        const x = Math.floor(from.x + ((to.x - from.x) * step) / 400);
        const y = Math.floor(from.y + ((to.y - from.y) * step) / 400);
        if ((x !== start[0] || y !== start[1]) && isBlocked(grid, x, y)) hits++;
      }
      // Sampling can miss a line that barely touches a corner, but never the reverse.
      if (hits > 0) expect(isClearWalk(grid, from, to)).toBe(false);
      if (isClearWalk(grid, from, to)) expect(hits).toBe(0);
    }
  });
});
