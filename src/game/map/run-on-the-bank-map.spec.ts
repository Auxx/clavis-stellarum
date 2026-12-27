import { describe, expect, it } from 'vitest';
import { HUB_BUILDINGS } from '../campaign/visit';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { RUN_ON_THE_BANK } from '../scenarios/run-on-the-bank';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { VALUES } from '../values';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isFreeGround,
  isReached,
} from './map-checks';
import { objectTiles, tileAt, tileIndex, TileKind, type TilePosition } from './map-data';
import {
  DISPATCH_TOWER,
  EAST_FIELD,
  EAST_GAP,
  HUB_BUILDING_PLACES,
  RUN_ON_THE_BANK_MAP,
  SOUTH_FIELD,
  SOUTH_GAP,
} from './run-on-the-bank-map';

const map = loadMap(RUN_ON_THE_BANK_MAP, 200);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;
const { buildings, construction } = VALUES;

const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const shelters = map.objects.map((object) =>
  objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
);
const start = () =>
  createMission({ scenario: RUN_ON_THE_BANK, seed: 1, hubBuildings: HUB_BUILDINGS });
/** The camp centre, with its middle on `B`. */
const centre = { x: map.blueStart.x - 1, y: map.blueStart.y - 1, width: 3, height: 3 };

/** How far every tile is from the nearest of some tiles, walking straight and diagonally. */
function walksTo(tiles: readonly TilePosition[]): number[] {
  const walks = map.tiles.map(() => Infinity);
  const queue = new Set(tiles.map(({ x, y }) => tileIndex(map, x, y)));
  for (const index of queue) walks[index] = 0;
  // Every tile that gets nearer is looked at again, also while looping.
  for (const from of queue) {
    queue.delete(from);
    const x = from % map.width;
    const y = Math.floor(from / map.width);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        // No cutting of corners.
        if (isBlocked(grid, x + dx, y + dy)) continue;
        if (isBlocked(grid, x + dx, y) || isBlocked(grid, x, y + dy)) continue;
        const to = tileIndex(map, x + dx, y + dy);
        const walk = (walks[from] as number) + Math.hypot(dx, dy);
        if (walk >= (walks[to] as number) - 1e-9) continue;
        walks[to] = walk;
        queue.add(to);
      }
    }
  }
  return walks;
}

/** How near a way that is given by its bends comes to a place. */
function nearestOn(way: readonly TilePosition[], place: TilePosition): number {
  const steps = 50;
  const apart = way.slice(1).flatMap((to, index) => {
    const from = way[index] ?? to;
    return Array.from({ length: steps + 1 }, (_, step) => {
      const share = step / steps;
      const at = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
      return distance(at, place);
    });
  });
  return Math.min(...apart);
}

describe('the map of Run on the bank (AC-WAR-003.3)', () => {
  it('has the city in the west, and no camp of an opponent', () => {
    for (const place of [DISPATCH_TOWER, ...Object.values(HUB_BUILDING_PLACES)]) {
      expect(place.x).toBeLessThan(map.width / 3);
    }
    expect(map.redStart).toBeNull();
    expect(map.dark).toBe(false);
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has its fields outside the ridges', () => {
    const fields = connectedRegions(map, TileKind.Substrate).map(boundingRect);
    expect(fields).toEqual([EAST_FIELD, SOUTH_FIELD]);
    expect(EAST_FIELD.x).toBeGreaterThan(EAST_GAP.x);
    expect(SOUTH_FIELD.y).toBeGreaterThan(SOUTH_GAP.y);
  });

  it('has ice for a second pump in reach of the camp centre', () => {
    const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
    const pump = start().buildings.find(({ type }) => type === 'waterPump');
    const free = ice.filter(({ x, y }) => x !== pump?.x || y !== pump.y);
    expect(ice).toHaveLength(2);
    expect(free).toHaveLength(1);
    for (const { x, y } of free) {
      expect(distanceToRect({ x: x + 1, y: y + 1 }, centre)).toBeLessThanOrEqual(
        construction.range,
      );
    }
  });

  it('has everybody on free tiles, and the buildings apart on free ground', () => {
    const state = start();
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
    const taken = new Set<number>();
    for (const { type, x, y } of state.buildings) {
      const { size } = buildings[type];
      if (type !== 'waterPump') expect(isFreeGround(map, { x, y, ...size }), type).toBe(true);
      for (let dy = 0; dy < size.height; dy++) {
        for (let dx = 0; dx < size.width; dx++) {
          expect(tileAt(map, x + dx, y + dy), type).not.toBe(TileKind.Rock);
          taken.add(tileIndex(map, x + dx, y + dy));
        }
      }
    }
    const area = state.buildings.reduce((sum, { type }) => {
      const { width, height } = buildings[type].size;
      return sum + width * height;
    }, 0);
    expect(taken.size).toBe(area);
  });

  it('has the road on open ground', () => {
    for (const { x, y } of map.tracks.flat()) {
      expect(tileAt(map, Math.floor(x), Math.floor(y))).toBe(TileKind.Ground);
    }
  });
});

describe('the ways into the city (AC-WAR-003.5)', () => {
  it.each([
    ['east', EAST_GAP, 0, 1],
    ['south', SOUTH_GAP, 1, 0],
  ])('are wide in the %s', (_, { x, y }, dx, dy) => {
    for (let step = -5; step <= 5; step++) {
      expect(isBlocked(grid, x + step * dx, y + step * dy)).toBe(false);
    }
  });

  it.each([
    ['east', { x: map.width - 1, y: 27 }, EAST_GAP, SOUTH_GAP],
    ['south', { x: 22, y: map.height - 1 }, SOUTH_GAP, EAST_GAP],
  ])('lead a wave from the %s through the gap on its side', (_, from, way, other) => {
    const state = start();
    for (const target of [DISPATCH_TOWER, ...Object.values(HUB_BUILDING_PLACES)]) {
      const path = [from, ...findPath(state.blocked, from, { x: target.x - 1, y: target.y })];
      expect(nearestOn(path, way)).toBeLessThan(8);
      // The bar stands near the south gap, inside the city.
      expect(nearestOn(path, other)).toBeGreaterThan(5);
    }
  });

  it.each([
    ['east', ({ x }: TilePosition) => x === map.width - 1],
    ['south', ({ y }: TilePosition) => y === map.height - 1],
  ])('leave a part of the %s edge that nobody sees at the start', (_, isEdge) => {
    const state = start();
    const open = ground.filter(isEdge);
    expect(open.length).toBeGreaterThan(20);
    for (const { type, x, y } of state.buildings) {
      const { vision, size } = buildings[type];
      expect(open.every((tile) => distanceToRect(tile, { x, y, ...size }) > vision)).toBe(true);
    }
  });

  it('has a road from the west for whoever comes to help', () => {
    expect(ground.filter(({ x }) => x === 0).length).toBeGreaterThan(2);
  });
});

describe('the shelters of Run on the bank (AC-MAP-004.5)', () => {
  it('are at most 20 tiles of walking from any place there is', () => {
    const walks = walksTo(shelters.flat());
    const far = ground.filter(({ x, y }) => (walks[tileIndex(map, x, y)] as number) > FURTHEST);
    expect(far).toEqual([]);
  });

  it('have room for all units of the start that a flare hurts', () => {
    const heavy = ['mainTank', 'harvester'];
    const light = start().units.filter(({ type }) => !heavy.includes(type));
    expect(light).toHaveLength(5);
    // One unit on each tile.
    for (const tiles of shelters) expect(tiles.length).toBeGreaterThanOrEqual(light.length);
  });
});
