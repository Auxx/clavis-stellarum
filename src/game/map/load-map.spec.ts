import { describe, expect, it } from 'vitest';
import { loadMap } from './load-map';
import { inBounds, isPassableTerrain, tileAt, tileIndex, TileKind } from './map-data';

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

  it('is plain data that survives a JSON round trip', () => {
    const map = loadMap(small, 100);
    expect(JSON.parse(JSON.stringify(map))).toEqual(map);
  });
});

describe('loadMap errors', () => {
  it('rejects rows of different lengths, naming the row', () => {
    expect(() => loadMap({ name: 'x', rows: ['B..', '.R'] }, 1)).toThrow(/row 2/);
  });

  it('rejects an unknown character, naming row and column', () => {
    expect(() => loadMap({ name: 'x', rows: ['B..', '.?R'] }, 1)).toThrow(/row 2, column 2/);
  });

  it('rejects a missing B or R', () => {
    expect(() => loadMap({ name: 'x', rows: ['B..'] }, 1)).toThrow(/R/);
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
