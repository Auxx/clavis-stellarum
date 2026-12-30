import { describe, expect, it } from 'vitest';
import { VALUES } from '../values';
import { loadMap } from './load-map';
import { boundingRect } from './map-checks';
import {
  CITY_OBJECT_KINDS,
  inBounds,
  isInShelter,
  isPassableTerrain,
  SHELTER_KINDS,
  type MapObjectKind,
  type MapPropKind,
  objectTiles,
  propTiles,
  redStartOf,
  tileAt,
  tileIndex,
  TileKind,
} from './map-data';

const small = { name: 'small', rows: ['B.s.', '#i1.', '.2.R'] };

describe('loadMap format', () => {
  it('loads width, height and name', () => {
    const map = loadMap(small, 100);
    expect(map.name).toBe('small');
    expect(map.width).toBe(4);
    expect(map.height).toBe(3);
    expect(map.tiles).toHaveLength(12);
  });

  it('maps characters to tile kinds', () => {
    const map = loadMap(small, 100);
    const { Ground, Rock, Substrate, Ice } = TileKind;
    // prettier-ignore
    expect(map.tiles).toEqual([
      Ground, Ground, Substrate, Ground,
      Rock, Ice, Ground, Ground,
      Ground, Ground, Ground, Ground,
    ]);
  });

  it('records the starts and route markers', () => {
    const map = loadMap(small, 100);
    expect(map.blueStart).toEqual({ x: 0, y: 0 });
    expect(map.redStart).toEqual({ x: 3, y: 2 });
    expect(map.routeMarkers1).toEqual([{ x: 2, y: 1 }]);
    expect(map.routeMarkers2).toEqual([{ x: 1, y: 2 }]);
  });

  it('may leave out R, for a map without a camp of red', () => {
    const map = loadMap({ name: 'peaceful', rows: ['B..'] }, 1);
    expect(map.redStart).toBeNull();
    expect(() => redStartOf(map)).toThrow(/"peaceful".*"R"/);
    expect(redStartOf(loadMap(small, 1))).toEqual({ x: 3, y: 2 });
  });

  it('is dark only where the map says so', () => {
    expect(loadMap(small, 1).dark).toBe(false);
    expect(loadMap({ ...small, dark: true }, 1).dark).toBe(true);
  });

  it('is a jungle only where the map says so, and then dark too (AC-MAP-005.1)', () => {
    expect(loadMap({ ...small, dark: true }, 1)).toMatchObject({ jungle: false, clearings: [] });
    const clearings = [{ x: 1.5, y: 0.5 }];
    const jungle = loadMap({ ...small, jungle: true, clearings }, 1);
    expect(jungle).toMatchObject({ jungle: true, dark: true, clearings });
  });

  it('is plain data that survives a JSON round trip', () => {
    const map = loadMap(small, 100);
    expect(JSON.parse(JSON.stringify(map))).toEqual(map);
  });
});

describe('nests (AC-WLD-004.1)', () => {
  it('are recorded, and are passable ground of their own kind', () => {
    const map = loadMap({ name: 'x', rows: ['Bn.', '..n'] }, 1);
    expect(map.nests).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 1 },
    ]);
    expect(tileAt(map, 1, 0)).toBe(TileKind.Nest);
    expect(isPassableTerrain(map, 1, 0)).toBe(true);
    expect(loadMap(small, 1).nests).toEqual([]);
  });
});

describe('the fuel deposit (AC-BLD-010.2)', () => {
  it('is full, and ground of its own kind that units can cross', () => {
    const map = loadMap({ name: 'x', rows: ['Bf.', '.f.'] }, 1);
    expect(tileAt(map, 1, 0)).toBe(TileKind.FuelDeposit);
    expect(isPassableTerrain(map, 1, 0)).toBe(true);
    expect(map.fuelLeft).toBe(VALUES.fuelDeposit.fuel);
    expect(loadMap(small, 1).fuelLeft).toBeNull();
  });
});

describe('loadMap errors', () => {
  it('rejects rows of different lengths, naming the row', () => {
    expect(() => loadMap({ name: 'x', rows: ['B..', '.R'] }, 1)).toThrow(/row 2/);
  });

  it('rejects an unknown character, naming row and column', () => {
    expect(() => loadMap({ name: 'x', rows: ['B..', '.?R'] }, 1)).toThrow(/row 2, column 2/);
  });

  it('rejects a missing B', () => {
    expect(() => loadMap({ name: 'x', rows: ['R..'] }, 1)).toThrow(/B/);
  });

  it('rejects a repeated B or R, naming the repeat', () => {
    expect(() => loadMap({ name: 'x', rows: ['BRR'] }, 1)).toThrow(/row 1, column 3/);
    expect(() => loadMap({ name: 'x', rows: ['BR', 'B.'] }, 1)).toThrow(/row 2, column 1/);
  });

  it('rejects an empty map and a missing name', () => {
    expect(() => loadMap({ name: 'x', rows: [] }, 1)).toThrow();
    expect(() => loadMap({ name: 'x', rows: [''] }, 1)).toThrow(/row 1 is empty/);
    expect(() => loadMap({ rows: ['BR'] }, 1)).toThrow();
  });
});

/** A map with an overhang at column 2, row 2, and a wreck at column 9, row 2, counted from 1. */
const withObjects = () => ({
  name: 'x',
  rows: [
    'B...............',
    '.####....#####..',
    '.####h...#####h.',
    '..hhhh....hhhhh.',
    '...............R',
  ],
  objects: [
    { kind: 'overhang', x: 1, y: 1 },
    { kind: 'wreck', x: 9, y: 1 },
  ],
});

describe('rock overhangs and wrecks (REQ-MAP-004)', () => {
  it('has rock and shelter where the rows show them, and keeps the list', () => {
    const map = loadMap(withObjects(), 1);
    expect(map.objects).toEqual(withObjects().objects);
    expect(tileAt(map, 1, 1)).toBe(TileKind.Rock);
    expect(tileAt(map, 5, 2)).toBe(TileKind.Shelter);
    expect(tileAt(map, 13, 2)).toBe(TileKind.Rock);
    expect(tileAt(map, 14, 3)).toBe(TileKind.Shelter);
    expect(loadMap(small, 1).objects).toEqual([]);
  });

  it('blocks movement with the object, but not with its shade (AC-MAP-004.2)', () => {
    const map = loadMap(withObjects(), 1);
    expect(isPassableTerrain(map, 4, 2)).toBe(false);
    expect(isPassableTerrain(map, 5, 2)).toBe(true);
  });

  it('is shelter where the tile under a point is one (AC-MAP-004.3)', () => {
    const map = loadMap(withObjects(), 1);
    expect(isInShelter(map, { x: 5, y: 2 })).toBe(true);
    expect(isInShelter(map, { x: 5.99, y: 2.99 })).toBe(true);
    expect(isInShelter(map, { x: 6, y: 2.5 })).toBe(false);
    expect(isInShelter(map, { x: 4.99, y: 2.5 })).toBe(false);
    expect(isInShelter(map, { x: -1, y: 99 })).toBe(false);
  });

  it.each(SHELTER_KINDS)('has the shade of the %s at its lower right (AC-MAP-004.1)', (kind) => {
    const tiles = objectTiles({ kind, x: 0, y: 0 });
    const of = (wanted: TileKind) => tiles.filter((tile) => tile.kind === wanted);
    const rock = of(TileKind.Rock);
    const shade = of(TileKind.Shelter);
    expect(rock.length + shade.length).toBe(tiles.length);
    expect(shade.length).toBeGreaterThanOrEqual(3);
    const right = Math.max(...rock.map(({ x }) => x));
    const bottom = Math.max(...rock.map(({ y }) => y));
    // Each tile of shade has the object at its upper left, next to it.
    for (const { x, y } of shade) {
      expect(x > right || y > bottom).toBe(true);
      expect(rock).toContainEqual({ x: x - 1, y: y - 1, kind: TileKind.Rock });
    }
    expect(shade.some(({ x }) => x > right)).toBe(true);
    expect(shade.some(({ y }) => y > bottom)).toBe(true);
  });

  const load = (change: (map: ReturnType<typeof withObjects>) => void) => () => {
    const definition = withObjects();
    change(definition);
    return loadMap(definition, 1);
  };
  const at = (kind: MapObjectKind, x: number, y: number) => ({ kind, x, y });

  it('rejects an object that reaches off the map', () => {
    expect(load((map) => map.objects.push(at('wreck', 12, 3)))).toThrow(
      /wreck at row 4, column 13 reaches off the map/,
    );
    expect(load((map) => map.objects.push(at('overhang', -1, 0)))).toThrow(/off the map/);
  });

  it('rejects an object that the rows show differently, naming the tile', () => {
    expect(load((map) => (map.rows[3] = '..hhh.....hhhhh.'))).toThrow(
      /overhang at row 2, column 2 needs "h" at row 4, column 6, but the map has "\."/,
    );
    expect(load((map) => (map.rows[1] = '.###s....#####..'))).toThrow(
      /needs "#" at row 2, column 5, but the map has "s"/,
    );
  });

  it('rejects objects that overlap', () => {
    expect(load((map) => map.objects.push(at('overhang', 9, 1)))).toThrow(
      /overhang at row 2, column 10 overlaps the wreck at row 2, column 10/,
    );
  });

  it('rejects a shade without what throws it', () => {
    expect(load((map) => map.objects.pop())).toThrow(/row 3, column 15 has shade .* no object/);
  });

  it('rejects an unknown kind and a place that is no whole tile', () => {
    expect(load((map) => (map.objects = [{ kind: 'tree', x: 1, y: 1 }]))).toThrow();
    expect(load((map) => map.objects.push(at('wreck', 1.5, 1)))).toThrow();
  });
});

describe('a settlement (AC-WAR-006.4)', () => {
  const map = () =>
    loadMap(
      {
        name: 'x',
        rows: ['B......', '.####..', '.#####.', '.#####.', '..###..', '.......'],
        objects: [{ kind: 'settlement', x: 1, y: 1 }],
      },
      1,
    );

  it('blocks movement and throws no shade', () => {
    const tiles = objectTiles({ kind: 'settlement', x: 1, y: 1 });
    expect(tiles.length).toBeGreaterThan(10);
    for (const { x, y, kind } of tiles) {
      expect(kind).toBe(TileKind.Rock);
      expect(isPassableTerrain(map(), x, y)).toBe(false);
    }
    expect(isPassableTerrain(map(), 5, 1)).toBe(true);
  });
});

describe('what stands in a city (AC-WAR-011.4)', () => {
  it.each(CITY_OBJECT_KINDS)(
    '%s fills a rectangle, blocks movement and throws no shade',
    (kind) => {
      const tiles = objectTiles({ kind, x: 0, y: 0 });
      const { width, height } = boundingRect(tiles);
      expect(tiles).toHaveLength(width * height);
      expect(new Set(tiles.map((tile) => tile.kind))).toEqual(new Set([TileKind.Rock]));
      const rows = Array.from({ length: height }, () => `.${'#'.repeat(width)}`);
      rows.push(`B${'.'.repeat(width)}`);
      const map = loadMap({ name: 'x', rows, objects: [{ kind, x: 1, y: 0 }] }, 1);
      for (const { x, y } of tiles) expect(isPassableTerrain(map, x + 1, y)).toBe(false);
    },
  );
});

describe('props and tracks', () => {
  const load = (extra: object) => loadMap({ name: 'small', rows: ['B...', '.#..'], ...extra }, 0);

  it('keeps them, and has none if the map says nothing', () => {
    const props = [{ kind: 'rover', x: 2.5, y: 0.5, angle: 1 }];
    const tracks = [
      [
        { x: 0.5, y: 0.5 },
        { x: 2.5, y: 0.5 },
      ],
    ];
    expect(load({ props, tracks })).toMatchObject({ props, tracks });
    expect(load({})).toMatchObject({ props: [], tracks: [] });
  });

  it('has a prop face right if it does not say where to', () => {
    expect(load({ props: [{ kind: 'beacon', x: 0.5, y: 1.5 }] }).props[0]?.angle).toBe(0);
  });

  it('leaves the terrain under a prop as it is, so that it is drawn as before', () => {
    const { tiles } = load({ props: [{ kind: 'rover', x: 3, y: 0.5 }] });
    expect(tiles).toEqual(load({}).tiles);
  });

  it('rejects a prop with a tile in rock or off the map', () => {
    const at = (kind: string, x: number, y: number) => () => load({ props: [{ kind, x, y }] });
    expect(at('beacon', 1.5, 1.5)).toThrow(/the beacon at 1.5, 1.5 is in rock or off the map/);
    expect(at('pickupPoint', 1.5, 1.5)).toThrow(/in rock or off the map/);
    expect(at('pickupPoint', 4, 0.5)).toThrow(/in rock or off the map/);
    // Its middle is on free ground, but one of its two tiles isn't.
    expect(at('rover', 2.2, 1.5)).toThrow(/in rock or off the map/);
    expect(at('rover', 3.8, 0.5)).toThrow(/in rock or off the map/);
    expect(at('rover', 3, 1.5)).not.toThrow();
  });

  it('rejects two props that block the same tile', () => {
    const rover = { kind: 'rover', x: 2, y: 0.5 };
    expect(() => load({ props: [rover, { kind: 'beacon', x: 2.5, y: 0.5 }] })).toThrow(
      /the beacon at 2.5, 0.5 is on another prop/,
    );
    // Nothing gets in the way of what is painted on the ground.
    expect(() => load({ props: [rover, { kind: 'pickupPoint', x: 2.5, y: 0.5 }] })).not.toThrow();
    expect(() => load({ props: [rover, { kind: 'beacon', x: 3.5, y: 0.5 }] })).not.toThrow();
  });
});

describe('propTiles', () => {
  const tiles = (kind: MapPropKind, x: number, y = 4.5) => propTiles({ kind, x, y, angle: 0 });

  it('are the tiles that something blocks, or none', () => {
    expect(tiles('beacon', 3.5)).toEqual([{ x: 3, y: 4 }]);
    const pair = [
      { x: 3, y: 4 },
      { x: 4, y: 4 },
    ];
    expect(tiles('rover', 4)).toEqual(pair);
    expect(tiles('surveyTeam', 4)).toEqual(pair);
    expect(tiles('pickupPoint', 3.5)).toEqual([]);
  });

  it('are those that it covers most of if it lies across more', () => {
    expect(tiles('beacon', 3.1, 4.9)).toEqual([{ x: 3, y: 4 }]);
    expect(tiles('surveyTeam', 3.6)).toEqual(tiles('surveyTeam', 4));
    expect(tiles('surveyTeam', 4.4)).toEqual(tiles('surveyTeam', 4));
  });
});

describe('substrate', () => {
  it('gives substrate tiles the amount and other tiles 0', () => {
    const map = loadMap(small, 250);
    expect(map.substrate).toHaveLength(12);
    expect(map.substrate[tileIndex(map, 2, 0)]).toBe(250);
    expect(map.substrate.filter((v) => v > 0)).toHaveLength(1);
    expect(map.substrate[tileIndex(map, 0, 0)]).toBe(0);
  });

  it('is a plain array that can change', () => {
    const map = loadMap(small, 250);
    map.substrate[2] = 240;
    expect(map.substrate[2]).toBe(240);
    expect(Array.isArray(map.substrate)).toBe(true);
  });
});

describe('helpers', () => {
  const map = loadMap(small, 1);

  it('inBounds checks the edges and corners', () => {
    expect(inBounds(map, 0, 0)).toBe(true);
    expect(inBounds(map, 3, 2)).toBe(true);
    expect(inBounds(map, 4, 2)).toBe(false);
    expect(inBounds(map, 3, 3)).toBe(false);
    expect(inBounds(map, -1, 0)).toBe(false);
    expect(inBounds(map, 0, -1)).toBe(false);
  });

  it('tileIndex is row-major', () => {
    expect(tileIndex(map, 0, 0)).toBe(0);
    expect(tileIndex(map, 3, 0)).toBe(3);
    expect(tileIndex(map, 0, 1)).toBe(4);
    expect(tileIndex(map, 3, 2)).toBe(11);
  });

  it('tileAt reads the tile at a position', () => {
    expect(tileAt(map, 2, 0)).toBe(TileKind.Substrate);
    expect(tileAt(map, 0, 1)).toBe(TileKind.Rock);
    expect(tileAt(map, 1, 1)).toBe(TileKind.Ice);
    expect(tileAt(map, 3, 2)).toBe(TileKind.Ground);
  });

  it('tileAt returns Rock outside the map', () => {
    expect(tileAt(map, -1, 0)).toBe(TileKind.Rock);
    expect(tileAt(map, 4, 0)).toBe(TileKind.Rock);
    expect(tileAt(map, 0, 3)).toBe(TileKind.Rock);
  });

  it('isPassableTerrain is false for rock and outside, true otherwise', () => {
    expect(isPassableTerrain(map, 0, 1)).toBe(false);
    expect(isPassableTerrain(map, -1, -1)).toBe(false);
    expect(isPassableTerrain(map, 4, 2)).toBe(false);
    expect(isPassableTerrain(map, 0, 0)).toBe(true);
    expect(isPassableTerrain(map, 2, 0)).toBe(true);
    expect(isPassableTerrain(map, 1, 1)).toBe(true);
    expect(isPassableTerrain(map, 3, 2)).toBe(true);
  });
});
