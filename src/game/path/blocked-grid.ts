import type { TileRect } from '../map/map-checks';
import { inBounds, isBlockingTerrain, type MapData, propTiles, tileIndex } from '../map/map-data';

const FREE = 0;
/** Under a building. Can be freed again. */
const BUILT = 1;
/** Rock, thicket, or under a prop. Permanent. */
const ROCK = 2;

/**
 * Which tiles block movement: the rock and thicket of the map, its props and whatever has been
 * blocked since, such as buildings. Plain data (A-1.13).
 *
 * Blocked rectangles are not counted, because buildings never overlap: freeing a
 * tile opens it however often it was blocked.
 */
export interface BlockedGrid {
  width: number;
  height: number;
  /** Goes up whenever a tile changes, so moving units know to look for a new path. */
  version: number;
  /** State of each tile, indexed by `tileIndex`. Read it through `isBlocked`. */
  tiles: number[];
}

export function createBlockedGrid(map: MapData): BlockedGrid {
  const tiles = map.tiles.map((kind) => (isBlockingTerrain(kind) ? ROCK : FREE));
  for (const { x, y } of map.props.flatMap(propTiles)) tiles[tileIndex(map, x, y)] = ROCK;
  return { width: map.width, height: map.height, version: 0, tiles };
}

/** Blocks the tiles of a rectangle. The part outside the map is ignored. */
export function blockRect(grid: BlockedGrid, rect: TileRect): void {
  changeRect(grid, rect, FREE, BUILT);
}

/** Frees the tiles of a rectangle, except rock and props. The part outside the map is ignored. */
export function freeRect(grid: BlockedGrid, rect: TileRect): void {
  changeRect(grid, rect, BUILT, FREE);
}

/** Whether units can't enter a tile. Anything outside the map is blocked. */
export function isBlocked(grid: BlockedGrid, x: number, y: number): boolean {
  return !inBounds(grid, x, y) || grid.tiles[tileIndex(grid, x, y)] !== FREE;
}

/** Changes the tiles of the rectangle that are `from` to `to`, raising the version if any were. */
function changeRect(grid: BlockedGrid, rect: TileRect, from: number, to: number): void {
  const right = Math.min(rect.x + rect.width, grid.width);
  const bottom = Math.min(rect.y + rect.height, grid.height);
  let changed = false;
  for (let y = Math.max(rect.y, 0); y < bottom; y++) {
    for (let x = Math.max(rect.x, 0); x < right; x++) {
      const index = tileIndex(grid, x, y);
      if (grid.tiles[index] !== from) continue;
      grid.tiles[index] = to;
      changed = true;
    }
  }
  if (changed) grid.version++;
}
