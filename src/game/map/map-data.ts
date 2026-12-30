/** The terrain of one tile. Only rock and thicket block movement: see `isBlockingTerrain`. */
export const TileKind = {
  Ground: 0,
  Rock: 1,
  Substrate: 2,
  Ice: 3,
  /** The shade of a map object, which protects units from flares (REQ-MAP-004). */
  Shelter: 4,
  /** Where packs of nippers come from (REQ-WLD-004). */
  Nest: 5,
  /** Plants that stand too close to pass. In the game it is rock with another look (AC-MAP-005.2). */
  Thicket: 6,
  /** The fuel that The big strike is about. Units can cross it, and only fuel rigs stand on it (AC-BLD-010.2). */
  FuelDeposit: 7,
} as const;
export type TileKind = (typeof TileKind)[keyof typeof TileKind];

export interface TilePosition {
  x: number;
  y: number;
}

/** The large objects whose shade is shelter: a rock overhang and a wreck (AC-MAP-004.1). */
export const SHELTER_KINDS = ['overhang', 'wreck'] as const;
export type ShelterKind = (typeof SHELTER_KINDS)[number];

/**
 * What stands between the buildings of Shinsei's city (AC-WAR-011.4): a row of houses, a block of flats, and
 * a long and a round glasshouse. They fill a rectangle, so that they can stand wall to wall along a street.
 */
export const CITY_OBJECT_KINDS = ['terrace', 'flats', 'glasshouse', 'glassDome'] as const;
export type CityObjectKind = (typeof CITY_OBJECT_KINDS)[number];

/** All large objects: those with shelter, and a settlement and those of a city, which throw none (AC-WAR-006.4). */
export const MAP_OBJECT_KINDS = [...SHELTER_KINDS, 'settlement', ...CITY_OBJECT_KINDS] as const;
export type MapObjectKind = (typeof MAP_OBJECT_KINDS)[number];

/** A large object on the map. `x` and `y` are the top-left tile of its shape. */
export interface MapObject extends TilePosition {
  kind: MapObjectKind;
}

/**
 * The tiles of each kind of object: `#` for the object itself, which blocks as rock does, and `h` for its
 * shade. The star never moves, so the shade is always at the lower right (D-9.3).
 */
const OBJECT_SHAPES: Record<MapObjectKind, readonly string[]> = {
  // prettier-ignore
  overhang: [
    '####.',
    '####h',
    '.hhhh',
  ],
  // prettier-ignore
  wreck: [
    '#####.',
    '#####h',
    '.hhhhh',
  ],
  // Its gardens are fenced in, so that nobody walks or constructs between the houses.
  // prettier-ignore
  settlement: [
    '####.',
    '#####',
    '#####',
    '.###.',
  ],
  terrace: ['######', '######'],
  flats: ['###', '###', '###'],
  glasshouse: ['###', '###'],
  glassDome: ['###', '###', '###'],
};

/** Whether an object is one of those with shelter. */
export function throwsShade(object: MapObject): object is MapObject & { kind: ShelterKind } {
  return SHELTER_KINDS.some((kind) => kind === object.kind);
}

/** The same for those of a city. */
export function isOfCity(object: MapObject): object is MapObject & { kind: CityObjectKind } {
  return CITY_OBJECT_KINDS.some((kind) => kind === object.kind);
}

/** The tiles an object takes, its shade included, wherever they are. */
export function objectTiles({ kind, x, y }: MapObject): (TilePosition & { kind: TileKind })[] {
  return OBJECT_SHAPES[kind].flatMap((row, dy) =>
    [...row].flatMap((char, dx) =>
      char === '.'
        ? []
        : [{ x: x + dx, y: y + dy, kind: char === '#' ? TileKind.Rock : TileKind.Shelter }],
    ),
  );
}

/** The small things that lie about in a mission (REQ-TUT-002). */
export const MAP_PROP_KINDS = ['beacon', 'rover', 'surveyTeam', 'pickupPoint'] as const;
export type MapPropKind = (typeof MAP_PROP_KINDS)[number];

/** A small thing on the ground. `x` and `y` are its middle, in tiles. */
export interface MapProp {
  kind: MapPropKind;
  x: number;
  y: number;
  /** Which way it faces, as `Unit` angles are given. */
  angle: number;
}

/**
 * How many tiles each kind of prop blocks, from left to right and from top to bottom (D-34.15).
 * Units have to get onto the pickup point, so it blocks none.
 */
const PROP_SIZES: Record<MapPropKind, { width: number; height: number } | null> = {
  beacon: { width: 1, height: 1 },
  rover: { width: 2, height: 1 },
  surveyTeam: { width: 2, height: 1 },
  pickupPoint: null,
};

/** The tiles that a prop blocks: those that its size covers most of, wherever they are. */
export function propTiles({ kind, x, y }: MapProp): TilePosition[] {
  const size = PROP_SIZES[kind];
  if (!size) return [];
  const left = Math.round(x - size.width / 2);
  const top = Math.round(y - size.height / 2);
  return Array.from({ length: size.width * size.height }, (_, i) => ({
    x: left + (i % size.width),
    y: top + Math.floor(i / size.width),
  }));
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
  /** Fuel left in the deposit, or null on a map without one. Changes during a mission. */
  fuelLeft: number | null;
  /** Blue's start (`B`). */
  blueStart: TilePosition;
  /** The opponent's camp (`R`), red's or another's, or null on a map without one. */
  redStart: TilePosition | null;
  /** Tiles marked `1`, used by raid routes. */
  routeMarkers1: TilePosition[];
  /** Tiles marked `2`, used by raid routes. */
  routeMarkers2: TilePosition[];
  /** Tiles marked `n`, the nests that packs come from. */
  nests: TilePosition[];
  /** The rock overhangs, wrecks, settlements and what stands in a city. Their tiles are in `tiles` too. */
  objects: MapObject[];
  /** What lies about. The tiles that it blocks are not rock in `tiles`: see `propTiles`. */
  props: MapProp[];
  /**
   * Tyre marks that were there before the mission and don't fade: the way each vehicle went, as
   * the points it bent towards, in tiles.
   */
  tracks: { x: number; y: number }[][];
  /** Whether the light is weaker than on other maps, because it is near the dark side (AC-ENC-003.2). */
  dark: boolean;
  /** Whether small glowing plants grow on the open ground, which is only for looks (AC-MAP-005.1). */
  jungle: boolean;
  /** Places round which none of those plants grow, such as where a goal has its mark, in tiles. */
  clearings: { x: number; y: number }[];
  /**
   * Draws the ground up to the edge of the map, without the rock that is otherwise around it. Only
   * for looks: nothing can leave the map.
   */
  openEdge: boolean;
}

/** The opponent's camp, for what is measured from it. Throws on a map without one. */
export function redStartOf({ name, redStart }: MapData): TilePosition {
  if (!redStart) throw new Error(`Map "${name}" has no "R", the opponent's camp, to measure from`);
  return redStart;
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

/** Whether nothing can cross terrain of this kind, or be built on it. */
export function isBlockingTerrain(kind: TileKind): boolean {
  return kind === TileKind.Rock || kind === TileKind.Thicket;
}

/** Whether the terrain lets units move. Buildings and props are not considered. */
export function isPassableTerrain(map: MapData, x: number, y: number): boolean {
  return !isBlockingTerrain(tileAt(map, x, y));
}

/** Whether a point is in shelter, such as the place of a unit: whether its tile is (AC-MAP-004.3). */
export function isInShelter(map: MapData, point: TilePosition): boolean {
  return tileAt(map, Math.floor(point.x), Math.floor(point.y)) === TileKind.Shelter;
}
