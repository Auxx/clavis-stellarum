import type { TileRect } from '../map/map-checks';
import { inBounds, type TilePosition, tileIndex } from '../map/map-data';
import { clearHeap, createHeap, popHeap, pushHeap } from './binary-heap';
import { type BlockedGrid, isBlocked } from './blocked-grid';

// Step costs in whole numbers, so that equal walks compare as equal, without
// rounding. 8119 / 5741 is the square root of 2 to 8 digits.
const STRAIGHT = 5741;
const DIAGONAL = 8119;

/** The four sides of a tile, clockwise from the top. Neighbours in this list share a corner. */
const SIDE_X = [0, 1, 0, -1];
const SIDE_Y = [-1, 0, 1, 0];

// Scratch space, kept between searches and as large as the largest grid so far.
// It is not mission state. An entry counts only if its stamp is the number of
// the running search, so nothing has to be cleared in between.
let search = 0;
/** The search that last reached each tile. */
let reachedIn = new Uint32Array(0);
/** The search that last closed each tile, fixing its cost. */
let closedIn = new Uint32Array(0);
/** Cost of the shortest way found to each tile. */
let costs = new Int32Array(0);
/** The tile before each tile on that way. */
let parents = new Int32Array(0);
const open = createHeap();

/**
 * The way from `start` to `target` over free tiles, in 8 directions, without
 * cutting the corners of blocked tiles (AC-UNT-003.1). Only the turning points
 * are given: a unit can go in a straight line from each to the next. The start
 * tile is left out, and may itself be blocked.
 *
 * If the target can't be reached, the path ends in the reachable tile nearest to
 * it in a straight line, the shortest walk among equals (AC-UNT-003.2). The path
 * is empty if that is the start, or if there is no way off a blocked start. Throws if the
 * start is off the grid or a position is not a whole tile.
 *
 * To go to a building, whose tiles are blocked, give its tiles as `building` and a tile in
 * it as the target. The path then ends at the first tile found that touches the building,
 * also at a corner. Without it the search would go through every tile there is.
 */
export function findPath(
  grid: BlockedGrid,
  start: TilePosition,
  target: TilePosition,
  building?: TileRect,
): TilePosition[] {
  if (
    ![start.x, start.y, target.x, target.y].every(Number.isInteger) ||
    !inBounds(grid, start.x, start.y)
  ) {
    throw new RangeError(
      `need whole tiles and a start on the grid, got ${start.x}, ${start.y} to ${target.x}, ${target.y}`,
    );
  }
  const startIndex = tileIndex(grid, start.x, start.y);
  const end = searchPath(grid, startIndex, target, building);
  return turningPoints(grid, start, tracePath(grid, startIndex, end));
}

/**
 * A* from the start, with the octile distance as heuristic. Returns the tile
 * where the path should end, and leaves the way there in `parents`.
 */
function searchPath(
  grid: BlockedGrid,
  startIndex: number,
  target: TilePosition,
  building?: TileRect,
): number {
  prepare(grid.width * grid.height);
  clearHeap(open);
  reachedIn[startIndex] = search;
  costs[startIndex] = 0;
  pushHeap(open, 0, 0, startIndex);

  // The closed tile nearest to the target, in case the target can't be reached. A
  // blocked start doesn't compete, so that a unit there leaves it if it can.
  let best = startIndex;
  let bestDistance = Infinity;
  let bestCost = Infinity;

  for (let index = popHeap(open); index !== undefined; index = popHeap(open)) {
    // A tile is pushed again when a shorter way to it turns up.
    if (closedIn[index] === search) continue;
    closedIn[index] = search;
    const x = index % grid.width;
    const y = (index - x) / grid.width;
    const cost = costs[index] as number;

    const distance = (x - target.x) ** 2 + (y - target.y) ** 2;
    if (
      !isBlocked(grid, x, y) &&
      (distance < bestDistance ||
        (distance === bestDistance && (cost < bestCost || (cost === bestCost && index < best))))
    ) {
      best = index;
      bestDistance = distance;
      bestCost = cost;
    }
    if (distance === 0) break;
    if (building && !isBlocked(grid, x, y) && touchesRect(building, x, y)) return index;

    // Straight steps come first, because a diagonal one needs both tiles beside it.
    let freeSides = 0;
    for (let side = 0; side < 4; side++) {
      const nx = x + (SIDE_X[side] as number);
      const ny = y + (SIDE_Y[side] as number);
      if (isBlocked(grid, nx, ny)) continue;
      freeSides |= 1 << side;
      reach(grid, index, nx, ny, cost + STRAIGHT, target);
    }
    for (let side = 0; side < 4; side++) {
      const nextSide = (side + 1) % 4;
      const both = (1 << side) | (1 << nextSide);
      if ((freeSides & both) !== both) continue;
      const nx = x + (SIDE_X[side] as number) + (SIDE_X[nextSide] as number);
      const ny = y + (SIDE_Y[side] as number) + (SIDE_Y[nextSide] as number);
      if (isBlocked(grid, nx, ny)) continue;
      reach(grid, index, nx, ny, cost + DIAGONAL, target);
    }
  }
  return best;
}

/** Whether a tile is in a rectangle or next to it, also at a corner. */
function touchesRect(rect: TileRect, x: number, y: number): boolean {
  return (
    x >= rect.x - 1 && x <= rect.x + rect.width && y >= rect.y - 1 && y <= rect.y + rect.height
  );
}

/** Opens a free tile next to the tile `from`, unless a way at least as short is known. */
function reach(
  grid: BlockedGrid,
  from: number,
  x: number,
  y: number,
  cost: number,
  target: TilePosition,
): void {
  const index = tileIndex(grid, x, y);
  // Closed tiles stop here too: the estimate is consistent, so theirs is the lowest cost.
  if (reachedIn[index] === search && cost >= (costs[index] as number)) return;
  reachedIn[index] = search;
  costs[index] = cost;
  parents[index] = from;
  const left = estimate(x, y, target);
  pushHeap(open, cost + left, left, index);
}

/** The cost of the walk to the target if nothing were in the way. Never too high. */
function estimate(x: number, y: number, target: TilePosition): number {
  const dx = Math.abs(x - target.x);
  const dy = Math.abs(y - target.y);
  return STRAIGHT * Math.abs(dx - dy) + DIAGONAL * Math.min(dx, dy);
}

/** Starts a new search over `size` tiles. */
function prepare(size: number): void {
  if (reachedIn.length < size) {
    reachedIn = new Uint32Array(size);
    closedIn = new Uint32Array(size);
    costs = new Int32Array(size);
    parents = new Int32Array(size);
  }
  if (search === 0xffffffff) {
    reachedIn.fill(0);
    closedIn.fill(0);
    search = 0;
  }
  search++;
}

/** The tiles from the one after the start to `end`. */
function tracePath(grid: BlockedGrid, startIndex: number, end: number): TilePosition[] {
  const path: TilePosition[] = [];
  for (let index = end; index !== startIndex; index = parents[index] as number) {
    const x = index % grid.width;
    path.push({ x, y: (index - x) / grid.width });
  }
  return path.reverse();
}

/**
 * Drops the steps a unit can skip by going straight: each point kept is the last
 * one along the path with a clear line from the point before.
 */
function turningPoints(
  grid: BlockedGrid,
  start: TilePosition,
  steps: TilePosition[],
): TilePosition[] {
  const points: TilePosition[] = [];
  let from = start;
  let next = 0;
  while (next < steps.length) {
    // Look back from the end, because a later step can be in sight again after a
    // hidden one. A single step is always clear.
    let last = steps.length - 1;
    while (last > next && !isClearLine(grid, from, steps[last] as TilePosition)) last--;
    from = steps[last] as TilePosition;
    points.push(from);
    next = last + 1;
  }
  return points;
}

/**
 * Whether the straight line between two tile centres touches no blocked tile,
 * apart from the one it starts on. Where it passes exactly through a corner, both
 * tiles beside the corner must be free, as for a diagonal step.
 */
function isClearLine(grid: BlockedGrid, from: TilePosition, to: TilePosition): boolean {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const stepX = Math.sign(to.x - from.x);
  const stepY = Math.sign(to.y - from.y);
  let { x, y } = from;
  while (x !== to.x || y !== to.y) {
    // Which edge of the tile the line reaches first: the one to the side (< 0),
    // the one above or below (> 0), or both at once, in a corner (0).
    const edge = (1 + 2 * Math.abs(x - from.x)) * dy - (1 + 2 * Math.abs(y - from.y)) * dx;
    if (edge === 0 && (isBlocked(grid, x + stepX, y) || isBlocked(grid, x, y + stepY))) {
      return false;
    }
    if (edge <= 0) x += stepX;
    if (edge >= 0) y += stepY;
    if (isBlocked(grid, x, y)) return false;
  }
  return true;
}
