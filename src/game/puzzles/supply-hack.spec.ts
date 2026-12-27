import { describe, expect, it } from 'vitest';
import { VALUES } from '../values';
import {
  createSupplyHack,
  isInReach,
  openNode,
  type SupplyHack,
  toggleMark,
  trapsAround,
  trapsHit,
} from './supply-hack';

// The game is type-checked without the DOM types, which declare it.
declare function structuredClone<T>(value: T): T;

const SIZE = VALUES.puzzles.supplyHack.sizes.small;
const MEDIUM = VALUES.puzzles.supplyHack.sizes.medium;
const nodesOf = (hack: SupplyHack) => hack.traps.map((_, node) => node);

/** The nodes that touch a node, diagonals included. */
function around(hack: SupplyHack, node: number): number[] {
  const x = node % hack.width;
  const y = Math.floor(node / hack.width);
  return nodesOf(hack).filter(
    (other) =>
      other !== node &&
      Math.abs((other % hack.width) - x) <= 1 &&
      Math.abs(Math.floor(other / hack.width) - y) <= 1,
  );
}

/**
 * The hidden nodes that hold no trap in any layout that fits the numbers on show. It reads only
 * what a player sees, so that it proves a puzzle can be solved without a guess, apart from the
 * solver that made it.
 */
function certainlySafe(hack: SupplyHack): number[] {
  const rules = nodesOf(hack)
    .filter((node) => hack.open[node])
    .map((node) => ({
      traps: trapsAround(hack, node),
      hidden: around(hack, node).filter((other) => !hack.open[other]),
    }));
  const cells = [...new Set(rules.flatMap((rule) => rule.hidden))];
  const trap = new Map<number, boolean>();
  const trappedSomewhere = new Set<number>();
  const fits = () =>
    rules.every((rule) => {
      const set = rule.hidden.filter((cell) => trap.get(cell) === true).length;
      const unknown = rule.hidden.filter((cell) => !trap.has(cell)).length;
      return set <= rule.traps && set + unknown >= rule.traps;
    });
  const tryFrom = (index: number): void => {
    const cell = cells[index];
    if (cell === undefined) {
      cells.filter((other) => trap.get(other)).forEach((other) => trappedSomewhere.add(other));
      return;
    }
    for (const value of [false, true]) {
      trap.set(cell, value);
      if (fits()) tryFrom(index + 1);
      trap.delete(cell);
    }
  };
  tryFrom(0);
  return cells.filter((cell) => !trappedSomewhere.has(cell));
}

/** Opens only nodes that are certainly safe, and returns how many it took, or -1 if it got stuck. */
function solveByDeduction(hack: SupplyHack): number {
  for (let moves = 1; ; moves++) {
    const next = certainlySafe(hack)
      .sort((a, b) => a - b)
      .find((node) => isInReach(hack, node));
    if (next === undefined) return -1;
    const result = openNode(hack, next);
    if (result === 'won') return moves;
    if (result !== 'safe') return -1;
  }
}

/** A board written out: S is the start, G the store, T a trap. Only the start is open. */
function hackOf(...rows: string[]): SupplyHack {
  const cells = rows.join('').split('');
  const none = () => cells.map(() => false);
  const hack: SupplyHack = {
    width: cells.length / rows.length,
    height: rows.length,
    start: cells.indexOf('S'),
    goal: cells.indexOf('G'),
    traps: cells.map((cell) => cell === 'T'),
    open: none(),
    marked: none(),
    hit: none(),
    outcome: 'playing',
  };
  hack.open[hack.start] = true;
  return hack;
}

//  0 1 2 3
//  4 5 6 7
//  8 9 10 11
const board = () => hackOf('...G', 'TTT.', 'S...');

describe('createSupplyHack', () => {
  it('has the small size unless told otherwise', () => {
    const hack = createSupplyHack(1);
    expect([hack.width, hack.height]).toEqual([5, 6]);
    expect(hack.traps).toHaveLength(30);
    expect(hack.traps.filter(Boolean)).toHaveLength(7);
  });

  it('can have a larger one', () => {
    const size = { width: 6, height: 7, traps: 11, deductions: 4 };
    for (let seed = 0; seed < 20; seed++) {
      const hack = createSupplyHack(seed, size);
      expect(hack.traps).toHaveLength(42);
      expect(hack.traps.filter(Boolean)).toHaveLength(11);
      expect(solveByDeduction(hack)).toBeGreaterThanOrEqual(4);
    }
  });

  it('makes 1,000 puzzles that can all be solved, with no trap at the start', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const hack = createSupplyHack(seed);
      expect(hack.start).toBeGreaterThanOrEqual((hack.height - 1) * hack.width);
      expect(hack.goal).toBeLessThan(hack.width);
      expect(hack.outcome).toBe('playing');
      expect(hack.open[hack.start]).toBe(true);
      // Nothing next to the start either, so it opens its neighbours.
      expect(trapsAround(hack, hack.start)).toBe(0);
      for (const node of [hack.start, hack.goal, ...around(hack, hack.start)]) {
        expect(hack.traps[node]).toBe(false);
      }
      expect(solveByDeduction(hack), `seed ${seed}`).toBeGreaterThanOrEqual(SIZE.deductions);
      expect(trapsHit(hack)).toBe(0);
    }
  });

  it('makes 200 medium puzzles that can all be solved, with no trap at the start', () => {
    for (let seed = 0; seed < 200; seed++) {
      const hack = createSupplyHack(seed, MEDIUM);
      expect([hack.width, hack.height]).toEqual([MEDIUM.width, MEDIUM.height]);
      expect(hack.traps.filter(Boolean)).toHaveLength(MEDIUM.traps);
      expect(trapsAround(hack, hack.start)).toBe(0);
      expect(hack.traps[hack.goal]).toBe(false);
      expect(solveByDeduction(hack), `seed ${seed}`).toBeGreaterThanOrEqual(MEDIUM.deductions);
    }
  });

  it('makes the same puzzle from the same seed, and another from another', () => {
    expect(createSupplyHack(7)).toEqual(createSupplyHack(7));
    expect(createSupplyHack(8).traps).not.toEqual(createSupplyHack(7).traps);
  });

  it('is plain data', () => {
    const hack = createSupplyHack(3);
    expect(structuredClone(hack)).toEqual(hack);
    expect(JSON.parse(JSON.stringify(hack))).toEqual(hack);
  });
});

describe('trapsAround', () => {
  it('counts the traps that touch a node, diagonals included', () => {
    expect(trapsAround(board(), 1)).toBe(3);
    expect(trapsAround(board(), 8)).toBe(2);
    expect(trapsAround(board(), 3)).toBe(1);
  });
});

describe('isInReach', () => {
  it('is true for a hidden node to a side of an open one', () => {
    const hack = board();
    expect(isInReach(hack, 9)).toBe(true);
    expect(isInReach(hack, 4)).toBe(true);
    // Only diagonally.
    expect(isInReach(hack, 5)).toBe(false);
    // Open already.
    expect(isInReach(hack, 8)).toBe(false);
  });
});

describe('openNode', () => {
  it('opens a safe node in reach', () => {
    const hack = board();
    expect(openNode(hack, 9)).toBe('safe');
    expect(hack.open[9]).toBe(true);
    expect(hack.outcome).toBe('playing');
  });

  it('opens the neighbours of a node with no traps around it too', () => {
    const hack = hackOf('T..G', '....', 'S...');
    expect(openNode(hack, 9)).toBe('won');
    expect(hack.open).toEqual([
      ...[false, true, true, true],
      ...[true, true, true, true],
      ...[true, true, true, true],
    ]);
  });

  it('wins on reaching the store', () => {
    const hack = board();
    for (const node of [9, 10, 11, 7]) expect(openNode(hack, node)).toBe('safe');
    expect(openNode(hack, 3)).toBe('won');
    expect(hack.outcome).toBe('won');
  });

  it('loses at the third trap', () => {
    const hack = board();
    expect(openNode(hack, 4)).toBe('trap');
    expect(openNode(hack, 9)).toBe('safe');
    expect(openNode(hack, 5)).toBe('trap');
    expect(openNode(hack, 10)).toBe('safe');
    expect(trapsHit(hack)).toBe(2);
    expect(hack.outcome).toBe('playing');
    expect(openNode(hack, 6)).toBe('lost');
    expect(trapsHit(hack)).toBe(3);
    expect(hack.outcome).toBe('lost');
  });

  it("doesn't hit a trap twice", () => {
    const hack = board();
    openNode(hack, 4);
    expect(isInReach(hack, 4)).toBe(false);
    expect(openNode(hack, 4)).toBe('notAllowed');
    expect(trapsHit(hack)).toBe(1);
  });

  it.each([
    ['out of reach', 2],
    ['open already', 8],
    ['off the board', 12],
    ['before the board', -1],
  ])('changes nothing for a node that is %s', (_, node) => {
    const hack = board();
    expect(openNode(hack, node)).toBe('notAllowed');
    expect(hack).toEqual(board());
  });

  it('changes nothing after the puzzle is won or lost', () => {
    const won = board();
    for (const node of [9, 10, 11, 7, 3]) openNode(won, node);
    const lost = board();
    for (const node of [4, 9, 5, 10, 6]) openNode(lost, node);
    for (const hack of [won, lost]) {
      const before = structuredClone(hack);
      // Node 2 is hidden, and in reach once the store is open.
      expect(openNode(hack, hack === won ? 2 : 11)).toBe('notAllowed');
      expect(toggleMark(hack, 2)).toBe('notAllowed');
      expect(hack).toEqual(before);
    }
  });
});

describe('toggleMark', () => {
  it('marks a hidden node and takes the mark away, in reach or not', () => {
    const hack = board();
    expect(toggleMark(hack, 1)).toBe('marked');
    expect(hack.marked[1]).toBe(true);
    expect(toggleMark(hack, 1)).toBe('unmarked');
    expect(hack).toEqual(board());
  });

  it("doesn't let a marked node be opened", () => {
    const hack = board();
    toggleMark(hack, 9);
    expect(openNode(hack, 9)).toBe('notAllowed');
    expect(hack.open[9]).toBe(false);
    toggleMark(hack, 9);
    expect(openNode(hack, 9)).toBe('safe');
  });

  it.each([
    ['the store', 3],
    ['an open node', 8],
    ['off the board', 12],
  ])("can't mark %s", (_, node) => {
    const hack = board();
    expect(toggleMark(hack, node)).toBe('notAllowed');
    expect(hack).toEqual(board());
  });

  it("can't mark a trap that was hit", () => {
    const hack = board();
    openNode(hack, 4);
    expect(toggleMark(hack, 4)).toBe('notAllowed');
  });

  it('loses its mark when the node opens with its neighbours', () => {
    const hack = hackOf('T..G', '....', 'S...');
    toggleMark(hack, 5);
    openNode(hack, 9);
    expect(hack.marked[5]).toBe(false);
  });
});
