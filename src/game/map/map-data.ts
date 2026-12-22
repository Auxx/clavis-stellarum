/** The terrain of one tile. Only rock blocks movement and construction. */
export const TileKind = {
  Ground: 0,
  Rock: 1,
  Substrate: 2,
  Ice: 3,
} as const;
export type TileKind = (typeof TileKind)[keyof typeof TileKind];

export interface TilePosition {
  x: number;
  y: number;
}

/**
 * A loaded map. Plain data (numbers, strings and arrays), so it can be copied
 * with `structuredClone` (A-1.13). Tiles are stored row by row.
 */
export interface MapData {
  name: string;
  width: number;
  height: number;
  /** Terrain of each tile, indexed by `tileIndex`. */
  tiles: TileKind[];
  /** Substrate left on each tile, indexed by `tileIndex`. Changes during a mission. */
  substrate: number[];
  /** Blue's start (`B`). */
  blueStart: TilePosition;
  /** Red's camp (`R`). */
  redStart: TilePosition;
  /** Tiles marked `1`, used by raid routes. */
  routeMarkers1: TilePosition[];
  /** Tiles marked `2`, used by raid routes. */
  routeMarkers2: TilePosition[];
}

type MapSize = Pick<MapData, 'width' | 'height'>;

export function inBounds(map: MapSize, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

/** Index of a tile in `tiles` and `substrate`. Doesn't check bounds. */
export function tileIndex(map: MapSize, x: number, y: number): number {
  return y * map.width + x;
}

/** The terrain at a tile. Anything outside the map counts as rock. */
export function tileAt(map: MapData, x: number, y: number): TileKind {
  return (inBounds(map, x, y) ? map.tiles[tileIndex(map, x, y)] : undefined) ?? TileKind.Rock;
}

/** Whether the terrain lets units move and buildings stand. Buildings are not considered. */
export function isPassableTerrain(map: MapData, x: number, y: number): boolean {
  return tileAt(map, x, y) !== TileKind.Rock;
}
