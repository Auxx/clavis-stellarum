/** Side of a cell in tiles, unless the grid is created with another. Affects speed only. */
const DEFAULT_CELL_SIZE = 4;

/** Anything with an id and a position in tiles. Positions are fractional. */
export interface GridItem {
  id: number;
  x: number;
  y: number;
}

/**
 * A grid of cells for finding items near a point (A-1.9). It is rebuilt from the
 * items each tick and is not part of the saved state. Items outside the map are
 * put in the nearest edge cell.
 *
 * It holds copies of the positions, so queries don't see items that have moved or
 * been removed since the last `rebuild`.
 */
export interface SpatialGrid {
  /** Side of a cell in tiles. */
  cellSize: number;
  /** Number of cell columns, covering the map width. */
  columns: number;
  /** Number of cell rows, covering the map height. */
  rows: number;
  /** Start in `ids` of each cell's items. Cell `c` spans `cellStart[c]` to `cellStart[c + 1]`. */
  cellStart: number[];
  /** Scratch space for `rebuild`: the next free slot of each cell. */
  cursor: number[];
  /**
   * Ids sorted by cell, and in input order within a cell. The arrays may be longer
   * than the last rebuild needed; `cellStart` says which entries are in use.
   */
  ids: number[];
  /** X positions, in the same order as `ids`. */
  xs: number[];
  /** Y positions, in the same order as `ids`. */
  ys: number[];
  /** Cell of each input item, in input order. Scratch space for `rebuild`. */
  itemCells: number[];
}

/**
 * Creates an empty grid for a map of `map.width` by `map.height` tiles, with
 * square cells `cellSize` tiles wide. Partial cells at the right and bottom edges
 * are kept.
 */
export function createSpatialGrid(
  map: { width: number; height: number },
  cellSize = DEFAULT_CELL_SIZE,
): SpatialGrid {
  if (!(cellSize > 0) || !(map.width > 0) || !(map.height > 0)) {
    throw new RangeError(
      `cell size and map size must be positive, got ${cellSize}, ${map.width}x${map.height}`,
    );
  }
  const columns = Math.ceil(map.width / cellSize);
  const rows = Math.ceil(map.height / cellSize);
  const cells = columns * rows;
  return {
    cellSize,
    columns,
    rows,
    cellStart: new Array<number>(cells + 1).fill(0),
    cursor: new Array<number>(cells).fill(0),
    ids: [],
    xs: [],
    ys: [],
    itemCells: [],
  };
}

/**
 * Replaces the contents of the grid with `items`. Each item goes into the cell
 * under its position. Costs time proportional to the items plus the cells, and
 * reuses the arrays, so it allocates only when there are more items than ever
 * before. Throws if a position is NaN, which would misplace other items.
 */
export function rebuild(grid: SpatialGrid, items: readonly GridItem[]): void {
  const { cellStart, cursor, ids, xs, ys, itemCells } = grid;
  const count = items.length;
  while (ids.length < count) {
    ids.push(0);
    xs.push(0);
    ys.push(0);
    itemCells.push(0);
  }

  cellStart.fill(0);
  for (let i = 0; i < count; i++) {
    const item = items[i] as GridItem;
    if (Number.isNaN(item.x) || Number.isNaN(item.y)) {
      throw new RangeError(`item ${item.id} has no real position: ${item.x}, ${item.y}`);
    }
    const cell = cellOf(grid, item.x, item.y);
    itemCells[i] = cell;
    cellStart[cell + 1] = (cellStart[cell + 1] ?? 0) + 1;
  }
  for (let c = 1; c < cellStart.length; c++) {
    cellStart[c] = (cellStart[c] ?? 0) + (cellStart[c - 1] ?? 0);
  }
  for (let c = 0; c < cursor.length; c++) {
    cursor[c] = cellStart[c] ?? 0;
  }
  for (let i = 0; i < count; i++) {
    const item = items[i] as GridItem;
    const cell = itemCells[i] ?? 0;
    const slot = cursor[cell] ?? 0;
    cursor[cell] = slot + 1;
    ids[slot] = item.id;
    xs[slot] = item.x;
    ys[slot] = item.y;
  }
}

/** Index of the cell under a position. Positions outside the map use the nearest edge cell. */
function cellOf(grid: SpatialGrid, x: number, y: number): number {
  const column = clamp(Math.floor(x / grid.cellSize), grid.columns - 1);
  const row = clamp(Math.floor(y / grid.cellSize), grid.rows - 1);
  return row * grid.columns + column;
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max);
}

/**
 * Writes the ids of every item whose centre is within `radius` tiles of (`x`, `y`)
 * into `out`, which is cleared first. An item exactly `radius` tiles away counts.
 * A radius of 0 finds only items at exactly (`x`, `y`).
 */
export function queryRadius(
  grid: SpatialGrid,
  x: number,
  y: number,
  radius: number,
  out: number[],
): void {
  if (!(radius >= 0)) {
    throw new RangeError(`radius must not be negative, got ${radius}`);
  }
  out.length = 0;
  const minColumn = clamp(Math.floor((x - radius) / grid.cellSize), grid.columns - 1);
  const maxColumn = clamp(Math.floor((x + radius) / grid.cellSize), grid.columns - 1);
  const minRow = clamp(Math.floor((y - radius) / grid.cellSize), grid.rows - 1);
  const maxRow = clamp(Math.floor((y + radius) / grid.cellSize), grid.rows - 1);
  const radiusSquared = radius * radius;
  for (let row = minRow; row <= maxRow; row++) {
    for (let column = minColumn; column <= maxColumn; column++) {
      const cell = row * grid.columns + column;
      const end = grid.cellStart[cell + 1] ?? 0;
      for (let slot = grid.cellStart[cell] ?? 0; slot < end; slot++) {
        const dx = (grid.xs[slot] ?? 0) - x;
        const dy = (grid.ys[slot] ?? 0) - y;
        if (dx * dx + dy * dy <= radiusSquared) {
          out.push(grid.ids[slot] ?? 0);
        }
      }
    }
  }
}

/**
 * Writes the ids of every item inside the rectangle from (`minX`, `minY`) to
 * (`maxX`, `maxY`) into `out`, which is cleared first. The borders are inclusive.
 * A rectangle with `minX` above `maxX`, or `minY` above `maxY`, finds nothing.
 */
export function queryRect(
  grid: SpatialGrid,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  out: number[],
): void {
  out.length = 0;
  const minColumn = clamp(Math.floor(minX / grid.cellSize), grid.columns - 1);
  const maxColumn = clamp(Math.floor(maxX / grid.cellSize), grid.columns - 1);
  const minRow = clamp(Math.floor(minY / grid.cellSize), grid.rows - 1);
  const maxRow = clamp(Math.floor(maxY / grid.cellSize), grid.rows - 1);
  for (let row = minRow; row <= maxRow; row++) {
    for (let column = minColumn; column <= maxColumn; column++) {
      const cell = row * grid.columns + column;
      const end = grid.cellStart[cell + 1] ?? 0;
      for (let slot = grid.cellStart[cell] ?? 0; slot < end; slot++) {
        const x = grid.xs[slot] ?? 0;
        const y = grid.ys[slot] ?? 0;
        if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
          out.push(grid.ids[slot] ?? 0);
        }
      }
    }
  }
}
