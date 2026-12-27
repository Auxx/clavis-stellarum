import { describe, expect, it } from 'vitest';
import {
  canRotate,
  connectedTiles,
  createGridRerouting,
  type GridRerouting,
  linesOf,
  passTime,
  rotateTile,
} from './grid-rerouting';
import { VALUES } from '../values';

// The game is type-checked without the DOM types, which declare it.
declare function structuredClone<T>(value: T): T;

// The bits of a tile's lines.
const UP = 1;
const RIGHT = 2;
const DOWN = 4;
const LEFT = 8;

/**
 * Turns every tile back to how it was drawn, by real moves, which takes four turns less the ones
 * that it has had.
 */
function solve(grid: GridRerouting): void {
  grid.lines.forEach((_, tile) => {
    while ((grid.turns[tile] ?? 0) % 4 !== 0 && grid.outcome === 'playing') {
      expect(rotateTile(grid, tile)).not.toBe('notAllowed');
    }
  });
}

/** The puzzle as it was drawn, before its tiles were turned about. */
const asDrawn = (grid: GridRerouting): GridRerouting => ({
  ...grid,
  turns: grid.turns.map(() => 0),
});

/** How many tiles it is along the lines from the reactor to each tile that is connected to it. */
function lengthsOfWays(grid: GridRerouting): Map<number, number> {
  const lengths = new Map([[grid.reactor, 0]]);
  const sides = [
    { line: UP, back: DOWN, step: -grid.width },
    { line: RIGHT, back: LEFT, step: 1 },
    { line: DOWN, back: UP, step: grid.width },
    { line: LEFT, back: RIGHT, step: -1 },
  ];
  // A map goes on to what is added to it on the way.
  for (const [tile, length] of lengths) {
    for (const { line, back, step } of sides) {
      const next = tile + step;
      const sameRow = Math.floor(next / grid.width) === Math.floor(tile / grid.width);
      if (Math.abs(step) === 1 && !sameRow) continue;
      if (!(linesOf(grid, tile) & line) || !(linesOf(grid, next) & back)) continue;
      if (!lengths.has(next)) lengths.set(next, length + 1);
    }
  }
  return lengths;
}

/** A row of tiles: the reactor on the left, a straight line, and a system on the right. */
function row(...turns: number[]): GridRerouting {
  return {
    width: 3,
    height: 1,
    reactor: 0,
    systems: [2],
    burnt: [],
    lines: [RIGHT, LEFT | RIGHT, LEFT],
    turns: turns.length ? turns : [0, 1, 0],
    time: 60,
    timeLeft: 60,
    outcome: 'playing',
  };
}

const wonOne = () => {
  const grid = row();
  rotateTile(grid, 1);
  return grid;
};
const lostOne = () => {
  const grid = row();
  passTime(grid, 60);
  return grid;
};

describe('createGridRerouting', () => {
  it('has the small size unless told otherwise', () => {
    const grid = createGridRerouting(1);
    expect([grid.width, grid.height]).toEqual([4, 5]);
    expect(grid.lines).toHaveLength(20);
    expect(grid.turns).toHaveLength(20);
    expect(grid.systems).toHaveLength(3);
    expect(grid.burnt).toEqual([]);
    expect(grid).toMatchObject({ time: 60, timeLeft: 60, outcome: 'playing' });
  });

  it('can have a larger one, with burnt-out tiles that are part of the way', () => {
    const size = { width: 5, height: 6, systems: 4, burnt: 2, time: 75 };
    for (let seed = 0; seed < 100; seed++) {
      const grid = createGridRerouting(seed, size);
      expect(grid.lines).toHaveLength(30);
      expect(grid.systems).toHaveLength(4);
      expect(grid.burnt).toHaveLength(2);
      expect(grid.time).toBe(75);
      const connected = connectedTiles(asDrawn(grid));
      for (const tile of grid.burnt) {
        expect(connected[tile]).toBe(true);
        expect(canRotate(grid, tile)).toBe(false);
      }
      solve(grid);
      expect(grid.outcome, `seed ${seed}`).toBe('won');
    }
  });

  it('makes 1,000 puzzles that can all be solved, none of them solved at the start', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const grid = createGridRerouting(seed);
      const connected = connectedTiles(grid);
      expect(new Set([grid.reactor, ...grid.systems]).size).toBe(4);
      expect(grid.systems.some((system) => connected[system])).toBe(false);
      solve(grid);
      expect(grid.outcome, `seed ${seed}`).toBe('won');
      expect(grid.systems.every((system) => connectedTiles(grid)[system])).toBe(true);
    }
  });

  it('makes 200 medium puzzles that can all be solved, with their burnt-out tiles as they are', () => {
    const size = VALUES.puzzles.gridRerouting.sizes.medium;
    for (let seed = 0; seed < 200; seed++) {
      const grid = createGridRerouting(seed, size);
      expect(grid.lines).toHaveLength(size.width * size.height);
      expect(grid.systems).toHaveLength(size.systems);
      expect(grid.burnt).toHaveLength(size.burnt);
      expect(grid.systems.some((system) => connectedTiles(grid)[system])).toBe(false);
      // The burnt-out tiles can't turn, so they already are as the solution has them.
      for (const tile of grid.burnt) expect(grid.turns[tile]).toBe(0);
      solve(grid);
      expect(grid.outcome, `seed ${seed}`).toBe('won');
    }
  });

  it('keeps the systems away from the reactor, and leaves enough tiles to turn', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const grid = createGridRerouting(seed);
      const lengths = lengthsOfWays(asDrawn(grid));
      for (const system of grid.systems) {
        expect(lengths.get(system), `seed ${seed}`).toBeGreaterThanOrEqual(3);
      }
      const toTurn = [...lengths.keys()].filter((tile) => canRotate(grid, tile));
      expect(toTurn.length, `seed ${seed}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('makes the same puzzle from the same seed, and another from another', () => {
    expect(createGridRerouting(7)).toEqual(createGridRerouting(7));
    expect(createGridRerouting(8).lines).not.toEqual(createGridRerouting(7).lines);
  });

  it('is plain data', () => {
    const grid = createGridRerouting(3);
    expect(structuredClone(grid)).toEqual(grid);
    expect(JSON.parse(JSON.stringify(grid))).toEqual(grid);
  });
});

describe('linesOf', () => {
  it('turns the lines of a tile clockwise', () => {
    const grid = row(0, 0, 0);
    grid.lines[1] = UP | LEFT;
    const after = [0, 1, 2, 3, 4].map((turns) => {
      grid.turns[1] = turns;
      return linesOf(grid, 1);
    });
    expect(after).toEqual([UP | LEFT, UP | RIGHT, RIGHT | DOWN, DOWN | LEFT, UP | LEFT]);
  });
});

describe('connectedTiles', () => {
  it('follows the lines from the reactor, where both tiles have one', () => {
    expect(connectedTiles(row(0, 0, 0))).toEqual([true, true, true]);
    expect(connectedTiles(row(0, 1, 0))).toEqual([true, false, false]);
    // The system points away.
    expect(connectedTiles(row(0, 0, 1))).toEqual([true, true, false]);
  });
});

describe('rotateTile', () => {
  it('gives a line a quarter turn, and wins once every system is connected', () => {
    const grid = row(0, 2, 0);
    grid.turns[1] = 3;
    grid.turns[2] = 0;
    expect(rotateTile(grid, 1)).toBe('won');
    expect(grid.turns[1]).toBe(4);
    expect(grid.outcome).toBe('won');
  });

  it("goes on while a system isn't connected", () => {
    const grid = row(0, 2, 0);
    expect(rotateTile(grid, 1)).toBe('rotated');
    expect(grid.outcome).toBe('playing');
  });

  it.each([
    ['the reactor', 0],
    ['a system', 2],
    ['off the board', 3],
    ['before the board', -1],
  ])("can't rotate %s", (_, tile) => {
    const grid = row();
    expect(canRotate(grid, tile)).toBe(false);
    expect(rotateTile(grid, tile)).toBe('notAllowed');
    expect(grid).toEqual(row());
  });

  it.each([
    ['an empty tile', (grid: GridRerouting) => (grid.lines[1] = 0)],
    ['a burnt-out one', (grid: GridRerouting) => grid.burnt.push(1)],
  ])("can't rotate %s", (_, spoil) => {
    const grid = row();
    spoil(grid);
    expect(canRotate(grid, 1)).toBe(false);
    expect(rotateTile(grid, 1)).toBe('notAllowed');
    expect(grid.turns).toEqual([0, 1, 0]);
  });

  it.each([
    ['won', wonOne],
    ['lost', lostOne],
  ])('changes nothing after the puzzle is %s', (_, finished) => {
    const grid = finished();
    expect(rotateTile(grid, 1)).toBe('notAllowed');
    expect(grid).toEqual(finished());
  });
});

describe('passTime', () => {
  it('counts the time down, and loses when it has run out', () => {
    const grid = row();
    expect(passTime(grid, 45)).toBe('running');
    expect(grid).toMatchObject({ timeLeft: 15, outcome: 'playing' });
    expect(passTime(grid, 15)).toBe('lost');
    expect(grid).toMatchObject({ timeLeft: 0, outcome: 'lost' });
  });

  it("doesn't go below no time left", () => {
    const grid = row();
    expect(passTime(grid, 100)).toBe('lost');
    expect(grid.timeLeft).toBe(0);
  });

  it.each([-1, Number.NaN])('changes nothing for %s seconds', (seconds) => {
    const grid = row();
    expect(passTime(grid, seconds)).toBe('notAllowed');
    expect(grid).toEqual(row());
  });

  it.each([
    ['won', wonOne],
    ['lost', lostOne],
  ])('changes nothing after the puzzle is %s', (_, finished) => {
    const grid = finished();
    expect(passTime(grid, 100)).toBe('notAllowed');
    expect(grid).toEqual(finished());
  });
});
