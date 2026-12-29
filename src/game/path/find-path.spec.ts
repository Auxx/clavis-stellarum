import { describe, expect, it } from 'vitest';
import { loadMap } from '../map/load-map';
import { redStartOf, type TilePosition, tileIndex, TileKind } from '../map/map-data';
import { TEST_MAP } from '../map/test-map';
import { createRandom, nextFloat, type RandomState } from '../random';
import {
  type BlockedGrid,
  blockRect,
  createBlockedGrid,
  freeRect,
  isBlocked,
} from './blocked-grid';
import { findPath } from './find-path';

// Not in the ES2023 types, and the game logic is checked without DOM or Node types.
declare function structuredClone<T>(value: T): T;

/** A grid from text, `#` for rock. */
function gridOf(...rows: string[]): BlockedGrid {
  const width = rows[0]?.length ?? 0;
  const tiles = rows.flatMap((row) =>
    [...row].map((char) => (char === '#' ? TileKind.Rock : TileKind.Ground)),
  );
  const nowhere = { x: 0, y: 0 };
  return createBlockedGrid({
    name: 'test',
    width,
    height: rows.length,
    tiles,
    substrate: tiles.map(() => 0),
    blueStart: nowhere,
    redStart: nowhere,
    routeMarkers1: [],
    routeMarkers2: [],
    nests: [],
    objects: [],
    props: [],
    tracks: [],
    dark: false,
    jungle: false,
    clearings: [],
    openEdge: false,
    fuelLeft: null,
  });
}

const at = (x: number, y: number): TilePosition => ({ x, y });

function randomInt(random: RandomState, below: number): number {
  return Math.floor(nextFloat(random) * below);
}

function randomGrid(random: RandomState, width: number, height: number, rock: number) {
  return gridOf(
    ...Array.from({ length: height }, () =>
      Array.from({ length: width }, () => (nextFloat(random) < rock ? '#' : '.')).join(''),
    ),
  );
}

/**
 * Whether the straight line between two tile centres touches a tile, its corners
 * included. A line touches a square unless one of their axes separates them.
 */
function touches(from: TilePosition, to: TilePosition, x: number, y: number): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const offLine = Math.abs(dx * (y - from.y) - dy * (x - from.x));
  return (
    x >= Math.min(from.x, to.x) &&
    x <= Math.max(from.x, to.x) &&
    y >= Math.min(from.y, to.y) &&
    y <= Math.max(from.y, to.y) &&
    offLine <= (Math.abs(dx) + Math.abs(dy)) / 2
  );
}

/** How near a leg may come to a blocked tile (D-14.8). */
const CLEARANCE = 0.4;

/** The distance from a point to the straight line between two others. */
function distanceToLine(point: TilePosition, from: TilePosition, to: TilePosition): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const squared = dx * dx + dy * dy;
  const along = squared && ((point.x - from.x) * dx + (point.y - from.y) * dy) / squared;
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(from.x + dx * share - point.x, from.y + dy * share - point.y);
}

/** The distance from the straight line between two tile centres to a tile. */
function distanceToTile(from: TilePosition, to: TilePosition, x: number, y: number): number {
  if (touches(from, to, x, y)) return 0;
  const corners = [-0.5, 0.5].flatMap((dx) => [-0.5, 0.5].map((dy) => at(x + dx, y + dy)));
  const fromEnds = [from, to].map((end) =>
    Math.hypot(Math.max(0, Math.abs(end.x - x) - 0.5), Math.max(0, Math.abs(end.y - y) - 0.5)),
  );
  return Math.min(...fromEnds, ...corners.map((corner) => distanceToLine(corner, from, to)));
}

/** Whether the straight line between two tile centres keeps the clearance from every blocked tile. */
function isClear(grid: BlockedGrid, from: TilePosition, to: TilePosition): boolean {
  for (let y = Math.min(from.y, to.y) - 1; y <= Math.max(from.y, to.y) + 1; y++) {
    for (let x = Math.min(from.x, to.x) - 1; x <= Math.max(from.x, to.x) + 1; x++) {
      if (isBlocked(grid, x, y) && distanceToTile(from, to, x, y) < CLEARANCE - 1e-6) return false;
    }
  }
  return true;
}

/** Fails if a leg of the path comes too near to a blocked tile. The start must be free. */
function expectWalkable(grid: BlockedGrid, start: TilePosition, path: TilePosition[]): void {
  let from = start;
  for (const to of path) {
    expect(to).not.toEqual(from);
    expect(isClear(grid, from, to), `leg ${JSON.stringify([from, to])} is clear`).toBe(true);
    from = to;
  }
}

function lengthOf(start: TilePosition, path: TilePosition[]): number {
  let length = 0;
  let from = start;
  for (const to of path) {
    length += Math.hypot(to.x - from.x, to.y - from.y);
    from = to;
  }
  return length;
}

/**
 * The length of the shortest way, tile by tile, from `start` to every tile, found
 * the slow and simple way. Infinity where there is none. Diagonal steps need both
 * tiles beside them free.
 */
function shortestLengths(grid: BlockedGrid, start: TilePosition): number[] {
  const lengths = new Array<number>(grid.width * grid.height).fill(Infinity);
  lengths[tileIndex(grid, start.x, start.y)] = 0;
  const queue = [start];
  for (const { x, y } of queue) {
    const length = lengths[tileIndex(grid, x, y)] ?? Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (isBlocked(grid, x + dx, y + dy)) continue;
        if (isBlocked(grid, x + dx, y) && dy !== 0) continue;
        if (isBlocked(grid, x, y + dy) && dx !== 0) continue;
        const index = tileIndex(grid, x + dx, y + dy);
        const next = length + Math.hypot(dx, dy);
        if (next < (lengths[index] ?? Infinity) - 1e-9) {
          lengths[index] = next;
          queue.push(at(x + dx, y + dy));
        }
      }
    }
  }
  return lengths;
}

/** Where a path should end: the reachable tile nearest to the target, then nearest to walk to. */
function expectedEnd(grid: BlockedGrid, lengths: number[], target: TilePosition): TilePosition {
  let best = at(-1, -1);
  let bestDistance = Infinity;
  let bestLength = Infinity;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const length = lengths[tileIndex(grid, x, y)] ?? Infinity;
      if (length === Infinity) continue;
      const distance = (x - target.x) ** 2 + (y - target.y) ** 2;
      const nearer = distance < bestDistance;
      if (nearer || (distance === bestDistance && length < bestLength - 1e-9)) {
        best = at(x, y);
        bestDistance = distance;
        bestLength = length;
      }
    }
  }
  return best;
}

describe('finding a path (AC-UNT-003.1)', () => {
  it('goes straight across open ground', () => {
    const grid = gridOf('........', '........', '........');
    const path = findPath(grid, at(1, 1), at(6, 1));
    expect(path.at(-1)).toEqual(at(6, 1));
    expect(lengthOf(at(1, 1), path)).toBe(5);
  });

  it('goes diagonally across open ground', () => {
    const grid = gridOf('.....', '.....', '.....', '.....', '.....');
    const path = findPath(grid, at(4, 0), at(0, 4));
    expect(path.at(-1)).toEqual(at(0, 4));
    expect(lengthOf(at(4, 0), path)).toBeCloseTo(4 * Math.SQRT2);
  });

  it('leaves the start tile out of the path', () => {
    const grid = gridOf('.....', '.....');
    expect(findPath(grid, at(0, 0), at(4, 1))).not.toContainEqual(at(0, 0));
  });

  it('goes round a wall through its only gap', () => {
    // prettier-ignore
    const grid = gridOf(
      '...#...',
      '...#...',
      '...#...',
      '...#...',
      '.......',
    );
    const start = at(1, 0);
    const path = findPath(grid, start, at(5, 0));
    expect(path.at(-1)).toEqual(at(5, 0));
    expectWalkable(grid, start, path);
  });

  it('goes round blocked rectangles, and through again once they are freed', () => {
    const grid = gridOf('.......', '.......', '.......');
    const building = { x: 3, y: 0, width: 1, height: 2 };
    blockRect(grid, building);
    const round = findPath(grid, at(0, 0), at(6, 0));
    expect(round.at(-1)).toEqual(at(6, 0));
    expectWalkable(grid, at(0, 0), round);
    expect(lengthOf(at(0, 0), round)).toBeGreaterThan(6);

    freeRect(grid, building);
    expect(lengthOf(at(0, 0), findPath(grid, at(0, 0), at(6, 0)))).toBe(6);
  });

  it('takes the shorter of two ways round', () => {
    // prettier-ignore
    const grid = gridOf(
      '.......',
      '...#...',
      '...#...',
      '...#...',
      '...#...',
      '.......',
    );
    const path = findPath(grid, at(2, 2), at(4, 2));
    expect(path.every(({ y }) => y <= 2)).toBe(true);
    expect(path.at(-1)).toEqual(at(4, 2));
  });

  it('never steps diagonally between two blocked tiles', () => {
    // prettier-ignore
    const grid = gridOf(
      '.#.',
      '#..',
      '...',
    );
    // The start is cut off, although the middle tile touches it at a corner.
    expect(findPath(grid, at(0, 0), at(2, 2))).toEqual([]);
  });

  it('never cuts the corner of a single blocked tile', () => {
    // prettier-ignore
    const grid = gridOf(
      '...',
      '.#.',
      '...',
    );
    const path = findPath(grid, at(0, 1), at(1, 0));
    expect(path).toEqual([at(0, 0), at(1, 0)]);
  });

  it('gives an empty path when the start is the target', () => {
    const grid = gridOf('...', '...');
    expect(findPath(grid, at(1, 1), at(1, 1))).toEqual([]);
  });

  it('lets a unit walk off a blocked tile', () => {
    const grid = gridOf('.....', '.....', '.....');
    blockRect(grid, { x: 0, y: 1, width: 2, height: 1 });
    const path = findPath(grid, at(1, 1), at(4, 1));
    expect(path.at(-1)).toEqual(at(4, 1));
    expect(lengthOf(at(1, 1), path)).toBe(3);
  });

  it('rejects a start outside the map and positions that are not whole tiles', () => {
    const grid = gridOf('...', '...');
    expect(() => findPath(grid, at(-1, 0), at(1, 1))).toThrow(RangeError);
    expect(() => findPath(grid, at(0, 2), at(1, 1))).toThrow(RangeError);
    expect(() => findPath(grid, at(0.5, 0), at(1, 1))).toThrow(RangeError);
    expect(() => findPath(grid, at(0, 0), at(1, NaN))).toThrow(RangeError);
  });
});

describe('straighter paths', () => {
  it('gives just the target across open ground at any angle', () => {
    const grid = gridOf(...new Array<string>(9).fill('............'));
    for (const target of [at(11, 3), at(2, 8), at(7, 5), at(11, 8)]) {
      expect(findPath(grid, at(1, 1), target)).toEqual([target]);
      expect(findPath(grid, target, at(1, 1))).toEqual([at(1, 1)]);
    }
  });

  it('has only a few points on a way round a wall', () => {
    const grid = gridOf(...new Array<string>(20).fill('....................'));
    blockRect(grid, { x: 10, y: 0, width: 1, height: 16 });
    const start = at(1, 2);
    const path = findPath(grid, start, at(18, 3));
    expect(path.at(-1)).toEqual(at(18, 3));
    expect(path.length).toBeLessThanOrEqual(4);
    expectWalkable(grid, start, path);
  });

  it('goes straight when the way is clear, although the tile path bends round rock', () => {
    const map = loadMap(TEST_MAP, 1);
    const path = findPath(createBlockedGrid(map), at(50, 58), at(61, 31));
    expect(path).toEqual([at(61, 31)]);
  });

  it('never gives a point that could be skipped', () => {
    const map = loadMap(TEST_MAP, 1);
    const grid = createBlockedGrid(map);
    const random = createRandom(8);
    for (let round = 0; round < 300; round++) {
      const start = at(randomInt(random, map.width), randomInt(random, map.height));
      const target = at(randomInt(random, map.width), randomInt(random, map.height));
      if (isBlocked(grid, start.x, start.y)) continue;
      const points = [start, ...findPath(grid, start, target)];
      for (let i = 2; i < points.length; i++) {
        const [from, to] = [points[i - 2], points[i]] as [TilePosition, TilePosition];
        expect(isClear(grid, from, to), JSON.stringify([from, to])).toBe(false);
      }
    }
  });

  it('does not let a leg pass through a corner beside a blocked tile', () => {
    // The straight line from the start to the target runs exactly through corners.
    const grid = gridOf('....', '....', '..#.', '....');
    const path = findPath(grid, at(0, 0), at(3, 3));
    expect(path.length).toBeGreaterThan(1);
    expectWalkable(grid, at(0, 0), path);
  });

  it('keeps the clearance on every leg on the test map (D-14.8)', () => {
    const map = loadMap(TEST_MAP, 1);
    const grid = createBlockedGrid(map);
    const random = createRandom(6);
    for (let round = 0; round < 200; round++) {
      const start = at(randomInt(random, map.width), randomInt(random, map.height));
      const target = at(randomInt(random, map.width), randomInt(random, map.height));
      if (isBlocked(grid, start.x, start.y)) continue;
      expectWalkable(grid, start, findPath(grid, start, target));
    }
  });
});

describe('unreachable targets (AC-UNT-003.2)', () => {
  it('goes to the tile nearest to a target on rock', () => {
    // prettier-ignore
    const grid = gridOf(
      '........',
      '....###.',
      '....###.',
      '....###.',
      '........',
    );
    // The middle of the rock is 2 tiles from its left, right, top and bottom
    // neighbours. The left one is the shortest walk.
    const path = findPath(grid, at(0, 2), at(5, 2));
    expect(path.at(-1)).toEqual(at(3, 2));
  });

  it('goes to the tile nearest to a target on an island cut off by rock', () => {
    // prettier-ignore
    const grid = gridOf(
      '..........',
      '....#####.',
      '....#...#.',
      '....#...#.',
      '....#####.',
      '..........',
    );
    const path = findPath(grid, at(0, 0), at(7, 2));
    // (9, 2) and (7, 0) are both 2 away, and (7, 0) is the shorter walk.
    expect(path.at(-1)).toEqual(at(7, 0));
    expectWalkable(grid, at(0, 0), path);
  });

  it('breaks ties by the shorter path, whichever side that is', () => {
    const grid = gridOf('.......', '...#...', '.......');
    expect(findPath(grid, at(0, 1), at(3, 1)).at(-1)).toEqual(at(2, 1));
    expect(findPath(grid, at(6, 1), at(3, 1)).at(-1)).toEqual(at(4, 1));
    expect(findPath(grid, at(3, 0), at(3, 1))).toEqual([]);
    expect(findPath(grid, at(3, 2), at(3, 1))).toEqual([]);
  });

  it('measures the nearest tile in a straight line, not by the walk', () => {
    // prettier-ignore
    const grid = gridOf(
      '.......',
      '.#####.',
      '.#...#.',
      '.#.#.#.',
      '...#.#.',
      '####.#.',
      '...#.#.',
    );
    // (2, 4) is only 2 steps away, but (4, 6), 10 steps away, is right beside the rock.
    expect(findPath(grid, at(0, 4), at(3, 6)).at(-1)).toEqual(at(4, 6));
  });

  it('goes to the nearest edge tile for a target outside the map', () => {
    const grid = gridOf('....', '....', '....');
    expect(findPath(grid, at(0, 0), at(9, 1)).at(-1)).toEqual(at(3, 1));
    expect(findPath(grid, at(3, 2), at(-2, -5)).at(-1)).toEqual(at(0, 0));
  });

  it('leaves a blocked start, even when it is the tile nearest to the target', () => {
    const grid = gridOf('.....', '.....', '.....', '.....', '.....');
    blockRect(grid, { x: 1, y: 1, width: 3, height: 3 });
    expect(findPath(grid, at(1, 2), at(2, 2))).toEqual([at(0, 2)]);
    // The middle has no free tile beside it, so there is no way out.
    expect(findPath(grid, at(2, 2), at(4, 4))).toEqual([]);
  });

  it('stays put when there is nowhere to go', () => {
    const grid = gridOf('.#.', '##.', '...');
    expect(findPath(grid, at(0, 0), at(2, 2))).toEqual([]);
  });
});

describe('any map', () => {
  it('ends in the right tile, on free tiles, by a shortest way', () => {
    const random = createRandom(13);
    for (let round = 0; round < 300; round++) {
      const width = 1 + randomInt(random, 14);
      const height = 1 + randomInt(random, 14);
      const grid = randomGrid(random, width, height, nextFloat(random) * 0.5);
      const start = at(randomInt(random, width), randomInt(random, height));
      const target = at(randomInt(random, width), randomInt(random, height));
      if (isBlocked(grid, start.x, start.y)) continue;

      const path = findPath(grid, start, target);
      const lengths = shortestLengths(grid, start);
      const end = expectedEnd(grid, lengths, target);
      expect(path.at(-1) ?? start).toEqual(end);
      expectWalkable(grid, start, path);
      const shortest = lengths[tileIndex(grid, end.x, end.y)] ?? 0;
      expect(lengthOf(start, path)).toBeLessThanOrEqual(shortest + 1e-9);
    }
  });
});

describe('the same answer every time (A-1.9)', () => {
  const map = loadMap(TEST_MAP, 1);
  const queries: [TilePosition, TilePosition][] = [
    [map.blueStart, redStartOf(map)],
    [redStartOf(map), map.blueStart],
    [map.blueStart, at(32, 32)],
    [at(3, 60), at(60, 3)],
  ];

  it('gives the same path for the same query, whatever was searched before', () => {
    const grid = createBlockedGrid(map);
    const small = gridOf('....', '.##.', '....');
    const first = queries.map(([start, target]) => findPath(grid, start, target));
    findPath(small, at(0, 1), at(3, 1));
    const again = queries.map(([start, target]) => findPath(grid, start, target));
    expect(again).toEqual(first);
    for (const [i, [start, target]] of [...queries.entries()].reverse()) {
      findPath(small, at(3, 2), at(0, 0));
      expect(findPath(structuredClone(grid), start, target)).toEqual(first[i]);
    }
  });

  it('does not change a path it gave earlier, or the grid', () => {
    const grid = createBlockedGrid(map);
    const before = structuredClone(grid);
    const path = findPath(grid, map.blueStart, redStartOf(map));
    const copy = structuredClone(path);
    findPath(grid, redStartOf(map), at(5, 5));
    expect(path).toEqual(copy);
    expect(grid).toEqual(before);
  });
});

describe('findPath to a building', () => {
  const ROWS = Array<string>(9).fill('.'.repeat(20));

  it('ends at the first tile that touches the building', () => {
    const grid = gridOf(...ROWS);
    const building = { x: 12, y: 3, width: 3, height: 3 };
    blockRect(grid, building);
    expect(findPath(grid, at(1, 4), at(13, 4), building)).toEqual([at(11, 4)]);
    // Already there.
    expect(findPath(grid, at(11, 4), at(13, 4), building)).toEqual([]);
  });

  it('goes round to a side that can be reached', () => {
    const grid = gridOf('...#......', '...#......', '...#......', '...#......', '..........');
    const building = { x: 4, y: 1, width: 2, height: 2 };
    blockRect(grid, building);
    const path = findPath(grid, at(0, 2), at(5, 2), building);
    expectWalkable(grid, at(0, 2), path);
    expect(path.at(-1)?.y).toBe(3);
  });

  it('ends as near to the middle as it can get, if the building cannot be reached', () => {
    const grid = gridOf('.....#....', '.....#....', '.....#....');
    const building = { x: 7, y: 1, width: 1, height: 1 };
    blockRect(grid, building);
    expect(findPath(grid, at(0, 1), at(7, 1), building)).toEqual([at(4, 1)]);
  });
});
