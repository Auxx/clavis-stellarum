import type { MapObject, TilePosition } from './map-data';

/** The rows of the city, which are a picture of it as those of a map are. */
const ROWS: readonly string[] = [
  'tttttttttt....tttttttttttt....tttttttttt',
  'ttttttt.t......t.tttttt.t......t.ttttttt',
  'tt....................................tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt...######...############......###...tt',
  'tt...######...############......###...tt',
  'tt...###......############......###...tt',
  'tt...###......############...######...tt',
  'tt...###......############...######...tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt...###........................###...tt',
  'tt...###........................###...tt',
  'tt...###........................###...tt',
  'tt...###........................###...tt',
  'tt...###........................###...tt',
  'tt...###........................###...tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt...###......#########......######...tt',
  'tt...###......#########......######...tt',
  'tt...###......#########.........###...tt',
  'tt...######...############......###...tt',
  'tt...######...############......###...tt',
  'tt....................................tt',
  'tt....................................tt',
  'tt....................................tt',
  'ttttttt.t......t.tttttt.t......t.ttttttt',
  'tttttttttt....tttttttttttt....tttttttttt',
];

/** The houses and glasshouses between the streets, by tiles of the city. */
const OBJECTS: readonly MapObject[] = [
  { kind: 'terrace', x: 5, y: 5 },
  { kind: 'flats', x: 5, y: 7 },
  { kind: 'terrace', x: 14, y: 5 },
  { kind: 'flats', x: 14, y: 7 },
  { kind: 'glassDome', x: 17, y: 7 },
  { kind: 'flats', x: 20, y: 5 },
  { kind: 'glassDome', x: 23, y: 5 },
  { kind: 'glasshouse', x: 20, y: 8 },
  { kind: 'glasshouse', x: 23, y: 8 },
  { kind: 'glassDome', x: 32, y: 5 },
  { kind: 'terrace', x: 29, y: 8 },
  { kind: 'flats', x: 5, y: 13 },
  { kind: 'glassDome', x: 5, y: 16 },
  { kind: 'glassDome', x: 32, y: 13 },
  { kind: 'flats', x: 32, y: 16 },
  { kind: 'flats', x: 5, y: 22 },
  { kind: 'terrace', x: 5, y: 25 },
  { kind: 'glassDome', x: 14, y: 22 },
  { kind: 'flats', x: 17, y: 22 },
  { kind: 'glasshouse', x: 14, y: 25 },
  { kind: 'glasshouse', x: 17, y: 25 },
  { kind: 'flats', x: 20, y: 22 },
  { kind: 'terrace', x: 20, y: 25 },
  { kind: 'terrace', x: 29, y: 22 },
  { kind: 'glassDome', x: 32, y: 24 },
];

/** The size of the city, in tiles. */
export const CITY_SIZE = { width: 40, height: 32 } as const;

/** A side of the city with two ways in, which a map can close. */
export type CityEdge = 'north' | 'south';

/** A way into the city. */
export interface CityWay {
  side: 'west' | 'east';
  /** A tile in the middle of the way, on the edge of the city. */
  middle: TilePosition;
  /** The tiles for gun turrets beside it, from the way outwards. */
  turrets: readonly TilePosition[];
}

/** Where Shinsei's buildings go: the top-left tile of each. The streets stay free (AC-WAR-011.3). */
export interface CityPlaces {
  headOffice: TilePosition;
  /** In the order in which a mission with fewer of them leaves them out from the end. */
  fuelPlants: readonly TilePosition[];
  barracks: TilePosition;
  vehicleFactory: TilePosition;
  geneClinic: TilePosition;
  radar: TilePosition;
  /** The tiles for gun turrets round the square of the head office. */
  officeTurrets: readonly TilePosition[];
  /** The two ways in that are open. */
  ways: readonly CityWay[];
}

const at = (x: number, y: number): TilePosition => ({ x, y });

const PLACES = {
  headOffice: at(18, 14),
  fuelPlants: [at(8, 7), at(30, 24), at(30, 6), at(23, 23), at(30, 15), at(30, 17)],
  barracks: at(30, 13),
  vehicleFactory: at(8, 13),
  geneClinic: at(8, 16),
  radar: at(8, 23),
  officeTurrets: [at(15, 13), at(24, 13), at(15, 18), at(24, 18)],
} as const satisfies Omit<CityPlaces, 'ways'>;

/** Each way in is this wide and as deep as the thicket round the city, in tiles. */
const WAY = { width: 4, depth: 2 } as const;
/** The first column of each way in, and the columns beside it with a place for a gun turret. */
const WAYS = [
  { side: 'west', from: 10, turrets: [9, 14, 7, 16] },
  { side: 'east', from: 26, turrets: [30, 25, 32, 23] },
] as const;

/** What a map gets for its city. */
export interface PlacedCity {
  /** The rows of the map with the city in them. */
  rows: string[];
  /** For the `objects` of the map, beside its own. */
  objects: MapObject[];
  places: CityPlaces;
}

/**
 * Sets Shinsei's city into the rows of a map, with its top-left tile at a place, in place of what the rows
 * have there. It closes the ways in on one side with thicket (`t`) or rock (`#`), and fills in the places
 * for the gun turrets beside them. Throws if a row has another length than the first, or if the city
 * doesn't fit.
 */
export function setShinseiCity(
  mapRows: readonly string[],
  corner: TilePosition,
  { closed, by }: { closed: CityEdge; by: 't' | '#' },
): PlacedCity {
  const width = mapRows[0]?.length ?? 0;
  mapRows.forEach((row, y) => {
    if (row.length === width) return;
    throw new Error(`Row ${y + 1} has ${row.length} tiles, but row 1 has ${width}`);
  });
  const fits =
    corner.x >= 0 &&
    corner.y >= 0 &&
    corner.x + CITY_SIZE.width <= width &&
    corner.y + CITY_SIZE.height <= mapRows.length;
  if (!fits) throw new Error(`The city doesn't fit on the map at ${corner.x}, ${corner.y}`);

  const cityRows = closeSide(closed, by);
  const rows = mapRows.map((row, y) => {
    const part = cityRows[y - corner.y];
    if (part === undefined) return row;
    return row.slice(0, corner.x) + part + row.slice(corner.x + CITY_SIZE.width);
  });
  const move = <T extends TilePosition>(one: T): T => ({
    ...one,
    x: one.x + corner.x,
    y: one.y + corner.y,
  });
  const isNorth = closed === 'south';
  const turretRow = isNorth ? WAY.depth - 1 : CITY_SIZE.height - WAY.depth;
  return {
    rows,
    objects: OBJECTS.map(move),
    places: {
      headOffice: move(PLACES.headOffice),
      fuelPlants: PLACES.fuelPlants.map(move),
      barracks: move(PLACES.barracks),
      vehicleFactory: move(PLACES.vehicleFactory),
      geneClinic: move(PLACES.geneClinic),
      radar: move(PLACES.radar),
      officeTurrets: PLACES.officeTurrets.map(move),
      ways: WAYS.map(({ side, from, turrets }) => ({
        side,
        middle: move(at(from + WAY.width / 2, isNorth ? 0 : CITY_SIZE.height - 1)),
        turrets: turrets.map((x) => move(at(x, turretRow))),
      })),
    },
  };
}

/** The rows of the city without the openings in the thicket on one side. */
function closeSide(closed: CityEdge, by: string): string[] {
  const isClosed = (y: number) =>
    closed === 'north' ? y < WAY.depth : y >= CITY_SIZE.height - WAY.depth;
  return ROWS.map((row, y) => (isClosed(y) ? row.replaceAll('.', by) : row));
}
