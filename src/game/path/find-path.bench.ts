import { test } from 'vitest';
import * as loading from '../map/load-map';
import * as mapData from '../map/map-data';
import * as testMap from '../map/test-map';
import * as blockedGrid from './blocked-grid';
import * as paths from './find-path';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { loadMap } = loading;
const { TEST_MAP } = testMap;
const { createBlockedGrid } = blockedGrid;
const { findPath } = paths;

// The path modules also call each other through the module runner, which is slow
// enough here to multiply the times. Vitest warns about it. A bundled build, as in
// the game, doesn't pay this, so check the 2 ms target against one.

test('pathfinding', async ({ bench }) => {
  const map = loadMap(TEST_MAP, 1);
  const grid = createBlockedGrid(map);

  // The slowest kind of query: a target that can't be reached, here rock by the
  // far edge, makes the search visit every tile it can reach.
  await bench('slowest path: unreachable target across the test map', () => {
    findPath(grid, { x: 2, y: 43 }, { x: 62, y: 35 });
  }).run();

  await bench('blue start to red start', () => {
    findPath(grid, map.blueStart, mapData.redStartOf(map));
  }).run();
});
