import { inBounds, type TilePosition, tileIndex } from '../map/map-data';
import { clearHeap, createHeap, popHeap, pushHeap } from './binary-heap';
import { type BlockedGrid, isBlocked } from './blocked-grid';

/** The four sides of a tile, clockwise from the top. Neighbours in this list share a corner. */
const SIDES = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const;

// Scratch space, not mission state.
const open = createHeap();

/**
 * The index of the free tile with the shortest walk from `start` among those that
 * `isWanted` accepts, or undefined if none can be reached. Steps go in 8 directions
 * without cutting the corners of blocked tiles, as in `findPath`. The start may be blocked.
 *
 * A tile that `isTaken` is passed over for one that isn't, if the walk to that is at most
 * `detour` tiles longer.
 *
 * It searches outwards until it finds a tile, so it goes through all of the map that can be
 * reached if there is none. Don't call it every tick.
 */
export function nearestTile(
  grid: BlockedGrid,
  start: TilePosition,
  isWanted: (index: number) => boolean,
  isTaken: (index: number) => boolean,
  detour: number,
): number | undefined {
  if (!inBounds(grid, start.x, start.y)) return undefined;
  const costs = new Float64Array(grid.width * grid.height).fill(Infinity);
  const closed = new Uint8Array(costs.length);
  const reach = (x: number, y: number, cost: number) => {
    const index = tileIndex(grid, x, y);
    if (cost >= (costs[index] as number)) return;
    costs[index] = cost;
    pushHeap(open, cost, 0, index);
  };
  clearHeap(open);
  reach(start.x, start.y, 0);

  let taken: number | undefined;
  let limit = Infinity;
  for (let index = popHeap(open); index !== undefined; index = popHeap(open)) {
    // A tile is pushed again when a shorter way to it turns up.
    if (closed[index]) continue;
    closed[index] = 1;
    const cost = costs[index] as number;
    if (cost > limit) break;
    const x = index % grid.width;
    const y = (index - x) / grid.width;
    if (!isBlocked(grid, x, y) && isWanted(index)) {
      if (!isTaken(index)) return index;
      if (taken === undefined) {
        taken = index;
        limit = cost + detour;
      }
    }
    SIDES.forEach((side, i) => {
      if (isBlocked(grid, x + side.x, y + side.y)) return;
      reach(x + side.x, y + side.y, cost + 1);
      // A diagonal step needs both tiles beside it.
      const next = SIDES[(i + 1) % 4] as TilePosition;
      if (isBlocked(grid, x + next.x, y + next.y)) return;
      const cornerX = x + side.x + next.x;
      const cornerY = y + side.y + next.y;
      if (!isBlocked(grid, cornerX, cornerY)) reach(cornerX, cornerY, cost + Math.SQRT2);
    });
  }
  return taken;
}
