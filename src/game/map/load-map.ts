import * as z from 'zod';
import { VALUES } from '../values';
import {
  inBounds,
  isPassableTerrain,
  MAP_OBJECT_KINDS,
  MAP_PROP_KINDS,
  type MapData,
  type MapObject,
  type MapProp,
  objectTiles,
  propTiles,
  type TilePosition,
  tileIndex,
  TileKind,
} from './map-data';

/**
 * A map as written in code (A-1.21): a name, one string per row, and the rock overhangs,
 * wrecks and settlements, each with the top-left tile of its shape. The rows show the tiles of those too, so
 * that they are a picture of the whole map, and loading checks that both agree.
 */
export const mapDefinitionSchema = z.object({
  name: z.string().min(1),
  rows: z.array(z.string()).min(1),
  objects: z
    .array(z.object({ kind: z.enum(MAP_OBJECT_KINDS), x: z.int(), y: z.int() }))
    .default([]),
  props: z
    .array(
      z.object({
        kind: z.enum(MAP_PROP_KINDS),
        x: z.number(),
        y: z.number(),
        angle: z.number().default(0),
      }),
    )
    .default([]),
  tracks: z.array(z.array(z.object({ x: z.number(), y: z.number() })).min(2)).default([]),
  dark: z.boolean().default(false),
  /** A jungle is always near the dark side, so its map is dark too. */
  jungle: z.boolean().default(false),
  clearings: z.array(z.object({ x: z.number(), y: z.number() })).default([]),
  openEdge: z.boolean().default(false),
});
export type MapDefinition = z.input<typeof mapDefinitionSchema>;

const TERRAIN: Record<string, TileKind> = {
  '.': TileKind.Ground,
  '#': TileKind.Rock,
  t: TileKind.Thicket,
  s: TileKind.Substrate,
  i: TileKind.Ice,
  h: TileKind.Shelter,
  n: TileKind.Nest,
  f: TileKind.FuelDeposit,
  B: TileKind.Ground,
  R: TileKind.Ground,
  '1': TileKind.Ground,
  '2': TileKind.Ground,
};

/** The character in the rows for each kind of tile that an object has. */
const OBJECT_CHARS: Partial<Record<TileKind, string>> = {
  [TileKind.Rock]: '#',
  [TileKind.Shelter]: 'h',
};

/** Checks a map definition and turns it into `MapData`. Throws with row and column on a mistake. */
export function loadMap(definition: unknown, substratePerTile: number): MapData {
  const { name, rows, objects, props, tracks, dark, jungle, clearings, openEdge } =
    mapDefinitionSchema.parse(definition);
  const width = rows[0]?.length ?? 0;
  if (width === 0) {
    throw new Error(`Map "${name}": row 1 is empty`);
  }

  const tiles: TileKind[] = [];
  const substrate: number[] = [];
  const routeMarkers1: TilePosition[] = [];
  const routeMarkers2: TilePosition[] = [];
  const nests: TilePosition[] = [];
  let blueStart: TilePosition | undefined;
  let redStart: TilePosition | undefined;

  rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(
        `Map "${name}": row ${y + 1} has ${row.length} tiles, but row 1 has ${width}`,
      );
    }
    [...row].forEach((char, x) => {
      const kind = TERRAIN[char];
      const where = `row ${y + 1}, column ${x + 1}`;
      if (kind === undefined) {
        throw new Error(`Map "${name}": unknown character "${char}" at ${where}`);
      }
      if (char === 'B' || char === 'R') {
        const existing = char === 'B' ? blueStart : redStart;
        if (existing) {
          throw new Error(`Map "${name}": repeated "${char}" at ${where}`);
        }
        if (char === 'B') blueStart = { x, y };
        else redStart = { x, y };
      } else if (char === '1') {
        routeMarkers1.push({ x, y });
      } else if (char === '2') {
        routeMarkers2.push({ x, y });
      } else if (char === 'n') {
        nests.push({ x, y });
      }
      tiles.push(kind);
      substrate.push(kind === TileKind.Substrate ? substratePerTile : 0);
    });
  });

  if (!blueStart) throw new Error(`Map "${name}": missing "B", blue's start`);

  checkObjects(name, rows, objects);

  const map: MapData = {
    name,
    width,
    height: rows.length,
    tiles,
    substrate,
    fuelLeft: tiles.includes(TileKind.FuelDeposit) ? VALUES.fuelDeposit.fuel : null,
    blueStart,
    redStart: redStart ?? null,
    routeMarkers1,
    routeMarkers2,
    nests,
    objects,
    props,
    tracks,
    dark: dark || jungle,
    jungle,
    clearings,
    openEdge,
  };
  checkProps(map, props);
  return map;
}

/**
 * Throws if a prop lies in rock or off the map, with its middle or with a tile that it blocks,
 * or if two block the same tile.
 */
function checkProps(map: MapData, props: readonly MapProp[]): void {
  const taken = new Set<number>();
  for (const prop of props) {
    const label = `the ${prop.kind} at ${prop.x}, ${prop.y}`;
    const middle = { x: Math.floor(prop.x), y: Math.floor(prop.y) };
    const tiles = propTiles(prop);
    if ([middle, ...tiles].some(({ x, y }) => !isPassableTerrain(map, x, y))) {
      throw new Error(`Map "${map.name}": ${label} is in rock or off the map`);
    }
    for (const { x, y } of tiles) {
      const index = tileIndex(map, x, y);
      if (taken.has(index)) throw new Error(`Map "${map.name}": ${label} is on another prop`);
      taken.add(index);
    }
  }
}

/**
 * Throws if an object doesn't fit on the map as the rows show it or overlaps another, or if
 * there is shade that no object throws. The rows all have the same length.
 */
function checkObjects(name: string, rows: readonly string[], objects: readonly MapObject[]): void {
  const size = { width: rows[0]?.length ?? 0, height: rows.length };
  const where = ({ x, y }: TilePosition) => `row ${y + 1}, column ${x + 1}`;
  const label = (object: MapObject) => `${object.kind} at ${where(object)}`;

  const owners = new Map<number, MapObject>();
  for (const object of objects) {
    const tiles = objectTiles(object);
    if (tiles.some(({ x, y }) => !inBounds(size, x, y))) {
      throw new Error(`Map "${name}": the ${label(object)} reaches off the map`);
    }
    for (const { x, y } of tiles) {
      const other = owners.get(tileIndex(size, x, y));
      if (other) {
        throw new Error(`Map "${name}": the ${label(object)} overlaps the ${label(other)}`);
      }
    }
    for (const tile of tiles) {
      const wanted = OBJECT_CHARS[tile.kind];
      const char = rows[tile.y]?.[tile.x];
      if (char !== wanted) {
        throw new Error(
          `Map "${name}": the ${label(object)} needs "${wanted}" at ${where(tile)}, ` +
            `but the map has "${char}"`,
        );
      }
      owners.set(tileIndex(size, tile.x, tile.y), object);
    }
  }

  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char === OBJECT_CHARS[TileKind.Shelter] && !owners.has(tileIndex(size, x, y))) {
        throw new Error(`Map "${name}": ${where({ x, y })} has shade that no object throws`);
      }
    });
  });
}
