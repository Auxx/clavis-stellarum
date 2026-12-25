import { describe, expect, it } from 'vitest';
import { loadMap } from '../map/load-map';
import { blockRect, createBlockedGrid, freeRect, isBlocked } from './blocked-grid';

const map = loadMap({ name: 'small', rows: ['B.s.#', '#i1..', '.2.R.', '.....'] }, 100);

/** The grid as text, `#` for a blocked tile. */
function draw(grid: ReturnType<typeof createBlockedGrid>): string[] {
  const rows: string[] = [];
  for (let y = 0; y < grid.height; y++) {
    let row = '';
    for (let x = 0; x < grid.width; x++) row += isBlocked(grid, x, y) ? '#' : '.';
    rows.push(row);
  }
  return rows;
}

const ROCK_ONLY = ['....#', '#....', '.....', '.....'];

describe('createBlockedGrid', () => {
  it('blocks only the rock tiles of a map without props', () => {
    expect(draw(createBlockedGrid(map))).toEqual(ROCK_ONLY);
  });

  it('blocks the tiles of what lies about for good, without a change to the map', () => {
    const withProps = loadMap(
      {
        name: 'small',
        rows: ['B.s.#', '#i1..', '.2.R.', '.....'],
        props: [
          { kind: 'beacon', x: 1.5, y: 1.5 },
          { kind: 'rover', x: 4, y: 2.5 },
          { kind: 'pickupPoint', x: 1.5, y: 3.5 },
        ],
      },
      100,
    );
    const grid = createBlockedGrid(withProps);
    const drawn = ['....#', '##...', '...##', '.....'];
    expect(draw(grid)).toEqual(drawn);
    expect(withProps.tiles).toEqual(map.tiles);

    const all = { x: 0, y: 0, width: 5, height: 4 };
    freeRect(grid, all);
    expect(draw(grid)).toEqual(drawn);
    blockRect(grid, all);
    freeRect(grid, all);
    expect(draw(grid)).toEqual(drawn);
  });

  it('counts everything outside the map as blocked', () => {
    const grid = createBlockedGrid(map);
    expect(isBlocked(grid, -1, 2)).toBe(true);
    expect(isBlocked(grid, 5, 2)).toBe(true);
    expect(isBlocked(grid, 2, -1)).toBe(true);
    expect(isBlocked(grid, 2, 4)).toBe(true);
  });

  it('is plain data that survives a JSON round trip (A-1.13)', () => {
    const grid = createBlockedGrid(map);
    blockRect(grid, { x: 1, y: 2, width: 2, height: 1 });
    expect(JSON.parse(JSON.stringify(grid))).toEqual(grid);
  });
});

describe('blockRect and freeRect', () => {
  it('blocks exactly the tiles of the rectangle and raises the version', () => {
    const grid = createBlockedGrid(map);
    const before = grid.version;
    blockRect(grid, { x: 1, y: 2, width: 3, height: 2 });
    expect(draw(grid)).toEqual(['....#', '#....', '.###.', '.###.']);
    expect(grid.version).toBeGreaterThan(before);
  });

  it('frees exactly the tiles of the rectangle and raises the version', () => {
    const grid = createBlockedGrid(map);
    blockRect(grid, { x: 1, y: 2, width: 3, height: 2 });
    const before = grid.version;
    freeRect(grid, { x: 2, y: 2, width: 2, height: 1 });
    expect(draw(grid)).toEqual(['....#', '#....', '.#...', '.###.']);
    expect(grid.version).toBeGreaterThan(before);
  });

  it('keeps the version when nothing changes', () => {
    const grid = createBlockedGrid(map);
    const rect = { x: 1, y: 2, width: 2, height: 2 };
    const untouched = grid.version;
    freeRect(grid, rect);
    expect(grid.version).toBe(untouched);
    blockRect(grid, { x: 4, y: 0, width: 1, height: 1 });
    expect(grid.version).toBe(untouched);

    blockRect(grid, rect);
    const blocked = grid.version;
    blockRect(grid, rect);
    isBlocked(grid, 1, 2);
    expect(grid.version).toBe(blocked);
  });

  it('raises the version when only some of the tiles change', () => {
    const grid = createBlockedGrid(map);
    blockRect(grid, { x: 1, y: 2, width: 2, height: 1 });
    const before = grid.version;
    blockRect(grid, { x: 1, y: 2, width: 3, height: 1 });
    expect(grid.version).toBeGreaterThan(before);
  });

  it('never frees rock', () => {
    const grid = createBlockedGrid(map);
    const all = { x: 0, y: 0, width: 5, height: 4 };
    const before = grid.version;
    freeRect(grid, all);
    expect(draw(grid)).toEqual(ROCK_ONLY);
    expect(grid.version).toBe(before);

    blockRect(grid, all);
    freeRect(grid, all);
    expect(draw(grid)).toEqual(ROCK_ONLY);
  });

  it('ignores the part of a rectangle outside the map', () => {
    const grid = createBlockedGrid(map);
    blockRect(grid, { x: 3, y: 3, width: 4, height: 4 });
    blockRect(grid, { x: -2, y: 2, width: 3, height: 1 });
    expect(draw(grid)).toEqual(['....#', '#....', '#....', '...##']);

    const before = grid.version;
    blockRect(grid, { x: 5, y: 0, width: 2, height: 2 });
    expect(grid.version).toBe(before);
  });

  it('leaves the map and other grids alone', () => {
    const tiles = [...map.tiles];
    const grid = createBlockedGrid(map);
    const other = createBlockedGrid(map);
    blockRect(grid, { x: 0, y: 2, width: 5, height: 2 });
    expect(map.tiles).toEqual(tiles);
    expect(draw(other)).toEqual(ROCK_ONLY);
  });
});
