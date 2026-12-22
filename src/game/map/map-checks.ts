import {
  type MapData,
  type TilePosition,
  isPassableTerrain,
  tileAt,
  tileIndex,
  TileKind,
} from './map-data';

/** A rectangle of tiles, `x` and `y` being its top-left tile. */
export interface TileRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Distance in tiles, in a straight line. */
export function distance(a: TilePosition, b: TilePosition): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance in tiles counting a diagonal step as one step. */
export function chebyshev(a: TilePosition, b: TilePosition): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Distance in tiles, in diagonal steps, from a tile to the nearest tile of a rectangle. */
export function distanceToRect(tile: TilePosition, rect: TileRect): number {
  const dx = Math.max(rect.x - tile.x, 0, tile.x - (rect.x + rect.width - 1));
  const dy = Math.max(rect.y - tile.y, 0, tile.y - (rect.y + rect.height - 1));
  return Math.max(dx, dy);
}

/** The rectangle of the given size centred on a tile. An even size reaches one tile less to the right and below. */
export function rectCentredOn(
  centre: TilePosition,
  size: { width: number; height: number },
): TileRect {
  return {
    x: centre.x - Math.floor(size.width / 2),
    y: centre.y - Math.floor(size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function tilesOfRect(rect: TileRect): TilePosition[] {
  const tiles: TilePosition[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}

const STEPS: readonly TilePosition[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * The tiles reachable from `start` over passable terrain, one step at a time
 * up, down, left or right. `blocked` can rule out more tiles. The result is
 * indexed by `tileIndex`; it is all false if `start` itself is not walkable.
 */
export function floodFill(
  map: MapData,
  start: TilePosition,
  blocked: (x: number, y: number) => boolean = () => false,
): boolean[] {
  const reached: boolean[] = new Array<boolean>(map.width * map.height).fill(false);
  const walkable = (x: number, y: number) => isPassableTerrain(map, x, y) && !blocked(x, y);
  if (!walkable(start.x, start.y)) return reached;
  reached[tileIndex(map, start.x, start.y)] = true;
  const queue: TilePosition[] = [start];
  // A for-of over an array also visits the items pushed while looping.
  for (const { x, y } of queue) {
    for (const step of STEPS) {
      const nx = x + step.x;
      const ny = y + step.y;
      if (!walkable(nx, ny) || reached[tileIndex(map, nx, ny)]) continue;
      reached[tileIndex(map, nx, ny)] = true;
      queue.push({ x: nx, y: ny });
    }
  }
  return reached;
}

export function isReached(map: MapData, reached: boolean[], tile: TilePosition): boolean {
  return reached[tileIndex(map, tile.x, tile.y)] === true;
}

/** Groups the tiles of one kind into connected regions (up, down, left, right). */
export function connectedRegions(map: MapData, kind: TileKind): TilePosition[][] {
  const seen = new Set<number>();
  const regions: TilePosition[][] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (tileAt(map, x, y) !== kind || seen.has(tileIndex(map, x, y))) continue;
      const region: TilePosition[] = [{ x, y }];
      seen.add(tileIndex(map, x, y));
      for (const tile of region) {
        for (const step of STEPS) {
          const nx = tile.x + step.x;
          const ny = tile.y + step.y;
          if (tileAt(map, nx, ny) !== kind || seen.has(tileIndex(map, nx, ny))) continue;
          seen.add(tileIndex(map, nx, ny));
          region.push({ x: nx, y: ny });
        }
      }
      regions.push(region);
    }
  }
  return regions;
}

/** The smallest rectangle that holds all the tiles. */
export function boundingRect(tiles: TilePosition[]): TileRect {
  const xs = tiles.map((t) => t.x);
  const ys = tiles.map((t) => t.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x + 1, height: Math.max(...ys) - y + 1 };
}

/** Whether every tile of the rectangle is plain ground, free for a building. */
export function isFreeGround(map: MapData, rect: TileRect): boolean {
  return tilesOfRect(rect).every((t) => tileAt(map, t.x, t.y) === TileKind.Ground);
}
