import { z } from 'zod';
import { type MapData, type TilePosition, TileKind } from './map-data';

/** A map as written in code (A-1.21): a name and one string per row. */
export const mapDefinitionSchema = z.object({
  name: z.string().min(1),
  rows: z.array(z.string()).min(1),
});
export type MapDefinition = z.input<typeof mapDefinitionSchema>;

const TERRAIN: Record<string, TileKind> = {
  '.': TileKind.Ground,
  '#': TileKind.Rock,
  s: TileKind.Substrate,
  i: TileKind.Ice,
  B: TileKind.Ground,
  R: TileKind.Ground,
  '1': TileKind.Ground,
  '2': TileKind.Ground,
};

/** Checks a map definition and turns it into `MapData`. Throws with row and column on a mistake. */
export function loadMap(definition: unknown, substratePerTile: number): MapData {
  const { name, rows } = mapDefinitionSchema.parse(definition);
  const width = rows[0]?.length ?? 0;
  if (width === 0) {
    throw new Error(`Map "${name}": row 1 is empty`);
  }

  const tiles: TileKind[] = [];
  const substrate: number[] = [];
  const routeMarkers1: TilePosition[] = [];
  const routeMarkers2: TilePosition[] = [];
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
      }
      tiles.push(kind);
      substrate.push(kind === TileKind.Substrate ? substratePerTile : 0);
    });
  });

  if (!blueStart) throw new Error(`Map "${name}": missing "B", blue's start`);
  if (!redStart) throw new Error(`Map "${name}": missing "R", red's camp`);

  return {
    name,
    width,
    height: rows.length,
    tiles,
    substrate,
    blueStart,
    redStart,
    routeMarkers1,
    routeMarkers2,
  };
}
