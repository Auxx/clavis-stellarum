import { describe, expect, it } from 'vitest';
import { type MapData, tileIndex } from '../map/map-data';
import { loadMap } from '../map/load-map';
import { createBlockedGrid } from './blocked-grid';
import { nearestTile } from './nearest-tile';

/** Finds the nearest `s`, those listed as taken counting only within the detour. */
function find(
  rows: string[],
  from: { x: number; y: number },
  taken: { x: number; y: number }[] = [],
  detour = 3,
) {
  const map: MapData = loadMap({ name: 'test', rows }, 1);
  const takenIndexes = new Set(taken.map(({ x, y }) => tileIndex(map, x, y)));
  const index = nearestTile(
    createBlockedGrid(map),
    from,
    (i) => map.substrate[i] === 1,
    (i) => takenIndexes.has(i),
    detour,
  );
  return index === undefined
    ? undefined
    : { x: index % map.width, y: Math.floor(index / map.width) };
}

describe('nearestTile', () => {
  it('finds the wanted tile with the shortest walk, not the nearest in a straight line', () => {
    const rows = ['BR......', '..#.....', '..#s....', '..#.....', '..#.....', 's.......'];
    expect(find(rows, { x: 1, y: 2 })).toEqual({ x: 0, y: 5 });
  });

  it('counts a diagonal step as longer than a straight one', () => {
    const rows = ['BR.......', '.........', '......s..', '.........', '...s.....'];
    // 3 tiles aside and 3 down is a walk of 4.2, and 5 straight on is 5.
    expect(find(rows, { x: 1, y: 2 })).toEqual({ x: 3, y: 4 });
    expect(find(rows, { x: 3, y: 2 })).toEqual({ x: 3, y: 4 });
    expect(find(rows, { x: 4, y: 2 })).toEqual({ x: 6, y: 2 });
  });

  it('counts the tile it starts on, also when it can only be left', () => {
    expect(find(['BRs.s'], { x: 2, y: 0 })).toEqual({ x: 2, y: 0 });
    expect(find(['BR#.s'], { x: 2, y: 0 })).toEqual({ x: 4, y: 0 });
  });

  it('finds nothing that is walled off, behind a corner, or not there', () => {
    expect(find(['BR#s'], { x: 0, y: 0 })).toBeUndefined();
    expect(find(['BR#', '##s'], { x: 1, y: 0 })).toBeUndefined();
    expect(find(['BR..'], { x: 0, y: 0 })).toBeUndefined();
  });

  it('goes a little farther for a tile that is not taken, but shares rather than go far', () => {
    const rows = ['BR.s..s...'];
    const taken = [{ x: 3, y: 0 }];
    expect(find(rows, { x: 1, y: 0 }, taken, 3)).toEqual({ x: 6, y: 0 });
    expect(find(rows, { x: 1, y: 0 }, taken, 2)).toEqual({ x: 3, y: 0 });
    expect(find(rows, { x: 1, y: 0 }, [...taken, { x: 6, y: 0 }], 9)).toEqual({ x: 3, y: 0 });
  });
});
