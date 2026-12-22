import { describe, expect, it } from 'vitest';
import { createRandom, nextFloat } from './random';
import { createSpatialGrid, queryRadius, queryRect, rebuild, type GridItem } from './spatial-grid';

/** Items at the given positions, with ids 0, 1, 2 ... in order. */
function itemsAt(...positions: [number, number][]): GridItem[] {
  return positions.map(([x, y], id) => ({ id, x, y }));
}

/** Random items in [-margin, size + margin] on each axis, from the seeded generator. */
function randomItems(
  seed: number,
  count: number,
  width: number,
  height: number,
  margin: number,
): GridItem[] {
  const random = createRandom(seed);
  const items: GridItem[] = [];
  for (let id = 0; id < count; id++) {
    const x = -margin + nextFloat(random) * (width + 2 * margin);
    const y = -margin + nextFloat(random) * (height + 2 * margin);
    items.push({ id, x, y });
  }
  return items;
}

/** The ids brute force finds within `radius` of (x, y), in input order. */
function bruteRadius(items: GridItem[], x: number, y: number, radius: number): number[] {
  return items
    .filter((item) => (item.x - x) ** 2 + (item.y - y) ** 2 <= radius * radius)
    .map((item) => item.id);
}

/** The ids brute force finds inside the rectangle, in input order. */
function bruteRect(
  items: GridItem[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): number[] {
  return items
    .filter((item) => item.x >= minX && item.x <= maxX && item.y >= minY && item.y <= maxY)
    .map((item) => item.id);
}

/** Sorted copy, for comparing results without caring about cell order. */
function sorted(ids: number[]): number[] {
  return [...ids].sort((a, b) => a - b);
}

describe('spatial grid: building', () => {
  it('puts each item in the cell under its position', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([0.5, 0.5], [4.5, 0.5], [7.9, 7.9]));
    // Cells are row by row: 0 is top left, 1 is top right, 3 is bottom right.
    expect(grid.cellStart.slice(0, 5)).toEqual([0, 1, 2, 2, 3]);
    expect(grid.ids.slice(0, 3)).toEqual([0, 1, 2]);
    expect(grid.xs.slice(0, 3)).toEqual([0.5, 4.5, 7.9]);
    expect(grid.ys.slice(0, 3)).toEqual([0.5, 0.5, 7.9]);
  });

  it('keeps input order within a cell', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([1, 1], [2, 2], [3, 3]));
    expect(grid.ids.slice(0, 3)).toEqual([0, 1, 2]);
  });

  it('clears the old contents on rebuild', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([1, 1], [5, 5], [6, 6]));
    rebuild(grid, itemsAt([7, 1]));
    const out: number[] = [];
    queryRect(grid, 0, 0, 8, 8, out);
    expect(out).toEqual([0]);
    expect(grid.cellStart[grid.columns * grid.rows]).toBe(1);
  });

  it('empties the grid when rebuilt with no items', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([1, 1]));
    rebuild(grid, []);
    const out: number[] = [];
    queryRadius(grid, 1, 1, 10, out);
    expect(out).toEqual([]);
  });

  it('keeps partial cells when the map size is not a multiple of the cell size', () => {
    const grid = createSpatialGrid({ width: 10, height: 7 }, 4);
    expect(grid.columns).toBe(3);
    expect(grid.rows).toBe(2);
    expect(grid.cellStart).toHaveLength(7);
  });

  it('puts items outside the map in the nearest edge cell', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([-3, -3], [9, 9], [8, 0]));
    // (-3, -3) goes to cell 0, (8, 0) to cell 1 and (9, 9) to cell 3.
    expect(grid.cellStart).toEqual([0, 1, 2, 2, 3]);
    expect(grid.ids.slice(0, 3)).toEqual([0, 2, 1]);
  });

  it('reuses its arrays between rebuilds', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, randomItems(1, 80, 16, 16, 0));
    const { ids, xs, ys, cellStart, cursor, itemCells } = grid;
    rebuild(grid, randomItems(2, 40, 16, 16, 0));
    expect(grid.ids).toBe(ids);
    expect(grid.xs).toBe(xs);
    expect(grid.ys).toBe(ys);
    expect(grid.cellStart).toBe(cellStart);
    expect(grid.cursor).toBe(cursor);
    expect(grid.itemCells).toBe(itemCells);
  });

  it('rejects an item without a real position', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    expect(() => rebuild(grid, itemsAt([1, 1], [NaN, 1]))).toThrow(RangeError);
    expect(() => rebuild(grid, itemsAt([1, 1], [1, NaN]))).toThrow(RangeError);
  });

  it('rejects a map size that is not positive', () => {
    expect(() => createSpatialGrid({ width: 0, height: 8 }, 4)).toThrow(RangeError);
    expect(() => createSpatialGrid({ width: 8, height: 0 }, 4)).toThrow(RangeError);
  });

  it('rejects a cell size that is not positive', () => {
    expect(() => createSpatialGrid({ width: 8, height: 8 }, 0)).toThrow(RangeError);
  });
});

describe('spatial grid: radius query', () => {
  it('finds items within the radius and not those outside it', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([5, 5], [9, 5], [12, 12], [5, 1]));
    const out: number[] = [];
    queryRadius(grid, 5, 5, 4, out);
    expect(sorted(out)).toEqual([0, 1, 3]);
  });

  it('counts an item exactly at the radius as within it', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    // Item 1 is exactly 3 tiles away, on a cell border.
    rebuild(grid, itemsAt([4, 4], [7, 4], [4, 7.0001]));
    const out: number[] = [];
    queryRadius(grid, 4, 4, 3, out);
    expect(sorted(out)).toEqual([0, 1]);
  });

  it('finds items on cell borders from either side', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([3.9, 8], [4, 8], [4.1, 8]));
    const out: number[] = [];
    queryRadius(grid, 4, 8, 0.5, out);
    expect(sorted(out)).toEqual([0, 1, 2]);
  });

  it('finds an item on the map edge', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([16, 16], [0, 0]));
    const out: number[] = [];
    queryRadius(grid, 15, 15, 2, out);
    expect(out).toEqual([0]);
    queryRadius(grid, 1, 1, 2, out);
    expect(out).toEqual([1]);
  });

  it('finds items slightly beyond the map edge', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([-0.4, 8], [16.3, 8]));
    const out: number[] = [];
    queryRadius(grid, 0, 8, 1, out);
    expect(out).toEqual([0]);
    queryRadius(grid, 16, 8, 1, out);
    expect(out).toEqual([1]);
    // The query circle starts beyond the last column, but still reaches the item at 16.3.
    queryRadius(grid, 17, 8, 1, out);
    expect(out).toEqual([1]);
  });

  it('handles map sizes that are not a multiple of the cell size', () => {
    const grid = createSpatialGrid({ width: 10, height: 7 }, 4);
    rebuild(grid, itemsAt([9.5, 6.5], [0.2, 0.2]));
    const out: number[] = [];
    queryRadius(grid, 9, 6, 1, out);
    expect(out).toEqual([0]);
    queryRadius(grid, 0, 0, 1, out);
    expect(out).toEqual([1]);
  });

  it('finds an item at the query centre with radius 0', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([5.5, 5.5], [5.5, 5.6]));
    const out: number[] = [];
    queryRadius(grid, 5.5, 5.5, 0, out);
    expect(out).toEqual([0]);
  });

  it('finds everything when the radius is larger than the map', () => {
    const grid = createSpatialGrid({ width: 10, height: 7 }, 4);
    const items = randomItems(5, 30, 10, 7, 0);
    rebuild(grid, items);
    const out: number[] = [];
    queryRadius(grid, 5, 3, 100, out);
    expect(sorted(out)).toEqual(sorted(bruteRadius(items, 5, 3, 100)));
    expect(out).toHaveLength(30);
  });

  it('finds items when the query centre is outside the map', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([0.5, 0.5], [15.5, 15.5]));
    const out: number[] = [];
    queryRadius(grid, -2, -2, 4, out);
    expect(out).toEqual([0]);
    queryRadius(grid, 20, 20, 8, out);
    expect(out).toEqual([1]);
  });

  it('returns nothing for a query that misses the map entirely', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([0.5, 0.5]));
    const out: number[] = [];
    queryRadius(grid, -50, -50, 3, out);
    expect(out).toEqual([]);
  });

  it('clears out before writing', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([1, 1]));
    const out = [99, 98];
    queryRadius(grid, 1, 1, 1, out);
    expect(out).toEqual([0]);
  });

  it('returns ids by cell, then in input order within a cell', () => {
    const grid = createSpatialGrid({ width: 8, height: 8 }, 4);
    rebuild(grid, itemsAt([5, 5], [2, 2], [5, 1], [1, 1]));
    const out: number[] = [];
    queryRadius(grid, 4, 4, 8, out);
    expect(out).toEqual([1, 3, 2, 0]);
  });

  it('rejects a negative radius', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    expect(() => queryRadius(grid, 1, 1, -1, [])).toThrow(RangeError);
  });

  it('matches a brute-force search over many seeded random items', () => {
    const width = 37;
    const height = 23;
    const items = randomItems(11, 500, width, height, 2);
    const grid = createSpatialGrid({ width, height }, 4);
    rebuild(grid, items);
    const random = createRandom(12);
    const out: number[] = [];
    for (let q = 0; q < 300; q++) {
      const x = -3 + nextFloat(random) * (width + 6);
      const y = -3 + nextFloat(random) * (height + 6);
      const radius = nextFloat(random) * 12;
      queryRadius(grid, x, y, radius, out);
      expect(sorted(out)).toEqual(sorted(bruteRadius(items, x, y, radius)));
    }
  });
});

describe('spatial grid: rectangle query', () => {
  it('finds items inside the rectangle and not those outside it', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([2, 2], [6, 2], [10, 10], [2, 9]));
    const out: number[] = [];
    queryRect(grid, 1, 1, 7, 5, out);
    expect(sorted(out)).toEqual([0, 1]);
  });

  it('counts items on the rectangle borders as inside', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([4, 4], [8, 8], [8.01, 8]));
    const out: number[] = [];
    queryRect(grid, 4, 4, 8, 8, out);
    expect(sorted(out)).toEqual([0, 1]);
  });

  it('finds items on the map edges and slightly beyond them', () => {
    const grid = createSpatialGrid({ width: 10, height: 7 }, 4);
    rebuild(grid, itemsAt([10, 7], [-0.2, -0.2], [0, 0]));
    const out: number[] = [];
    queryRect(grid, 9, 6, 10, 7, out);
    expect(out).toEqual([0]);
    queryRect(grid, -1, -1, 0, 0, out);
    expect(sorted(out)).toEqual([1, 2]);
  });

  it('returns nothing when the minimum is above the maximum', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([5, 5]));
    const out: number[] = [];
    queryRect(grid, 6, 0, 4, 16, out);
    expect(out).toEqual([]);
  });

  it('clears out before writing', () => {
    const grid = createSpatialGrid({ width: 16, height: 16 }, 4);
    rebuild(grid, itemsAt([5, 5]));
    const out = [7];
    queryRect(grid, 0, 0, 1, 1, out);
    expect(out).toEqual([]);
  });

  it('matches a brute-force search over many seeded random items', () => {
    const width = 37;
    const height = 23;
    const items = randomItems(13, 500, width, height, 2);
    const grid = createSpatialGrid({ width, height }, 4);
    rebuild(grid, items);
    const random = createRandom(14);
    const out: number[] = [];
    for (let q = 0; q < 300; q++) {
      const x0 = -3 + nextFloat(random) * (width + 6);
      const y0 = -3 + nextFloat(random) * (height + 6);
      const x1 = x0 + nextFloat(random) * 15;
      const y1 = y0 + nextFloat(random) * 15;
      queryRect(grid, x0, y0, x1, y1, out);
      expect(sorted(out)).toEqual(sorted(bruteRect(items, x0, y0, x1, y1)));
    }
  });
});
