import { test } from 'vitest';
import * as random from './random';
import * as spatialGrid from './spatial-grid';
import type { GridItem } from './spatial-grid';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createRandom, nextFloat } = random;
const { createSpatialGrid, queryRadius, rebuild } = spatialGrid;

const MAP_SIZE = 64;
const UNITS = 80;
const QUERIES = 80;
const RADIUS = 7;

test('spatial grid', async ({ bench }) => {
  const random = createRandom(1);
  const items: GridItem[] = [];
  for (let id = 0; id < UNITS; id++) {
    items.push({ id, x: nextFloat(random) * MAP_SIZE, y: nextFloat(random) * MAP_SIZE });
  }
  const centres: [number, number][] = [];
  for (let i = 0; i < QUERIES; i++) {
    centres.push([nextFloat(random) * MAP_SIZE, nextFloat(random) * MAP_SIZE]);
  }
  const grid = createSpatialGrid({ width: MAP_SIZE, height: MAP_SIZE });
  const out: number[] = [];

  await bench('rebuild 80 units', () => {
    rebuild(grid, items);
  }).run();

  rebuild(grid, items);
  await bench('80 radius queries of 7 tiles', () => {
    for (const [x, y] of centres) {
      queryRadius(grid, x, y, RADIUS, out);
    }
  }).run();
});
