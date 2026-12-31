import { describe, expect, it } from 'vitest';
import { checkDeploy } from '../buildings/deploy';
import { buildingsOfOutpost } from '../enemy/guards';
import { createMission } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { THROUGH_THE_GARDENS } from '../scenarios/through-the-gardens';
import { CITY_PARTS } from '../story/through-the-gardens';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, type Point } from '../units/unit';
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
  tilesOfRect,
} from './map-checks';
import { tileAt, tileIndex, TileKind, type TilePosition } from './map-data';
import {
  CAMP_MARK,
  CITY_CORNER,
  CITY_PLACES,
  EAST_NEST,
  GARDEN_PLACES,
  START_FIELD,
  START_ICE,
  THROUGH_THE_GARDENS_MAP,
  WEST_NEST,
} from './through-the-gardens-map';

const map = loadMap(THROUGH_THE_GARDENS_MAP, 200);
const { construction, buildings, throughTheGardens } = VALUES;

const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const start = () => createMission({ scenario: THROUGH_THE_GARDENS, seed: 1 });
const { blocked } = start();
const middle = ({ x, y }: TilePosition): Point => ({ x: x + 0.5, y: y + 0.5 });

/** The shortest way between two places, as points less than a tile apart. */
function wayBetween(from: TilePosition, to: TilePosition): Point[] {
  const path = [from, ...findPath(blocked, from, to)];
  return path.slice(1).flatMap((next, i) => {
    const last = path[i] ?? next;
    const count = Math.max(1, Math.ceil(distance(last, next)));
    return Array.from({ length: count + 1 }, (_, step) => ({
      x: last.x + ((next.x - last.x) * step) / count,
      y: last.y + ((next.y - last.y) * step) / count,
    }));
  });
}
const lengthOf = (way: readonly Point[]) =>
  way.reduce((sum, at, i) => sum + distance(at, way[i - 1] ?? at), 0);
/** Whether a place can still be reached from the start when these tiles are closed. */
function reachesPast(isClosed: (tile: TilePosition) => boolean, to: TilePosition): boolean {
  const closed = {
    ...map,
    tiles: map.tiles.map((kind, i) =>
      isClosed({ x: i % map.width, y: Math.floor(i / map.width) }) ? TileKind.Rock : kind,
    ),
  };
  return isReached(closed, floodFill(closed, map.blueStart), to);
}

describe('the map of Through the gardens (AC-WAR-013.2, AC-WAR-013.3)', () => {
  it('is a tall jungle, with blue in the south and the city in the north', () => {
    expect(map.jungle).toBe(true);
    expect(map.height).toBeGreaterThan(map.width);
    expect(map.width).toBeLessThanOrEqual(88);
    expect(map.height).toBeLessThanOrEqual(128);
    expect(map.blueStart.y).toBeGreaterThan(map.height * 0.8);
    expect(CITY_PLACES.headOffice.y).toBeLessThan(map.height * 0.2);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    const open = map.tiles.filter((kind) => kind !== TileKind.Rock && kind !== TileKind.Thicket);
    expect(ground).toHaveLength(open.length);
  });

  it('has a field and ice at the start and in each garden, and nowhere else', () => {
    const fields = connectedRegions(map, TileKind.Substrate).map(boundingRect);
    const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
    expect(fields).toHaveLength(4);
    expect(fields).toEqual(
      expect.arrayContaining([START_FIELD, ...GARDEN_PLACES.map(({ field }) => field)]),
    );
    expect(ice).toHaveLength(4);
    expect(ice).toEqual(
      expect.arrayContaining([START_ICE, ...GARDEN_PLACES.map((garden) => garden.ice)]),
    );
  });

  it.each([
    { name: 'the start', at: CAMP_MARK, field: START_FIELD, ice: START_ICE },
    ...GARDEN_PLACES.map((one) => ({ ...one, at: middle(one.middle) })),
  ])('has room for a camp at $name, with field and ice in reach', ({ at, field, ice }) => {
    const state = start();
    state.units = [];
    state.buildings = [];
    const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        Object.assign(camp, { x: at.x + dx, y: at.y + dy });
        expect(checkDeploy(state, camp.id)?.fits).toBe(true);
      }
    }
    expect(distanceToRect(at, field)).toBeLessThanOrEqual(12);
    expect(distanceToRect(at, ice)).toBeLessThanOrEqual(construction.range);
    const reach = 1 + construction.range;
    const free = ground.filter(
      ({ x, y }) =>
        Math.abs(x - at.x) <= reach &&
        Math.abs(y - at.y) <= reach &&
        tileAt(map, x, y) === TileKind.Ground,
    );
    expect(free.length).toBeGreaterThan(200);
  });

  it('has two nests, out of sight of every camp', () => {
    expect(map.nests).toHaveLength(2);
    expect(map.nests).toEqual(expect.arrayContaining([EAST_NEST, WEST_NEST]));
    for (const nest of map.nests) {
      for (const at of [CAMP_MARK, ...GARDEN_PLACES.map((one) => one.middle)]) {
        expect(distance(nest, at)).toBeGreaterThan(12);
      }
    }
  });
});

describe('the gardens on the way to the city (AC-WAR-013.3)', () => {
  const beforeCity = { x: CITY_CORNER.x + 20, y: CITY_CORNER.y + 36 };

  it('are farther and farther from the start, and nearer and nearer to the city', () => {
    const places = GARDEN_PLACES.map((one) => one.middle);
    const from = places.map((place) => lengthOf(wayBetween(map.blueStart, place)));
    expect(from).toEqual([...from].sort((a, b) => a - b));
    const left = places.map((place) => lengthOf(wayBetween(place, beforeCity)));
    expect(left).toEqual([...left].sort((a, b) => b - a));
  });

  it.each(GARDEN_PLACES.map((one) => [one.name, one.middle] as const))(
    'have two separate ways to the %s one',
    (_, to) => {
      const way = wayBetween(map.blueStart, to).filter(
        (at) => distance(at, map.blueStart) > 14 && distance(at, to) > 12,
      );
      expect(way.length).toBeGreaterThan(0);
      expect(reachesPast((tile) => way.some((at) => distance(tile, at) <= 2), to)).toBe(true);
    },
  );

  it('leave a way to every other garden and to the city past any one of them', () => {
    const { alertRange } = throughTheGardens.guards;
    for (const { name, middle: closed } of GARDEN_PLACES) {
      const others = GARDEN_PLACES.filter((one) => one.name !== name).map((one) => one.middle);
      for (const to of [...others, beforeCity]) {
        const isOpen = reachesPast((tile) => distance(tile, closed) <= alertRange, to);
        expect(isOpen, `${name} to ${to.x},${to.y}`).toBe(true);
      }
    }
  });

  it('have two slabs on the ways, which leave room to go round them', () => {
    const [first, second, third] = GARDEN_PLACES.map((one) => one.middle) as [
      TilePosition,
      TilePosition,
      TilePosition,
    ];
    const slabs = start().units.filter(({ type }) => type === 'slab');
    expect(slabs).toHaveLength(2);
    for (const slab of slabs) {
      expect(distance(slab, CAMP_MARK)).toBeGreaterThan(20);
      const past = (tile: TilePosition) => distance(middle(tile), slab) <= 3;
      for (const to of [...GARDEN_PLACES.map((one) => one.middle), beforeCity]) {
        expect(reachesPast(past, to)).toBe(true);
      }
      // Nor do Shinsei come by it when they fall back or raid, or they would provoke it.
      const shinseisWays = [
        [first, second],
        [second, third],
        [first, third],
        ...[third, second, first, map.blueStart].map((to) => [beforeCity, to] as const),
      ] as const;
      for (const [from, to] of shinseisWays) {
        const nearest = Math.min(...wayBetween(from, to).map((at) => distance(at, slab)));
        expect(nearest).toBeGreaterThan(VALUES.slabs.provokeRange + 3);
      }
      // Within a few tiles of it, somewhere to the left or right, there is ground to pass on.
      const row = all.filter(
        ({ x, y }) =>
          y === Math.floor(slab.y) &&
          Math.abs(x - slab.x) > 3 &&
          Math.abs(x - slab.x) < 9 &&
          !isBlocked(blocked, x, y),
      );
      expect(row.length).toBeGreaterThan(3);
    }
  });
});

describe("Shinsei's places in Through the gardens", () => {
  it('has everybody on free tiles, and the buildings apart on the right ground', () => {
    const state = start();
    expect(state.units.filter((unit) => !isOnFreeTile(state, unit))).toEqual([]);
    expect(deepestOverlap(state.units)).toBe(0);
    const taken = new Set<number>();
    let area = 0;
    for (const { type, x, y } of state.buildings) {
      const rect = { x, y, ...buildings[type].size };
      expect(isFreeGround(map, rect), `${type} ${x},${y}`).toBe(true);
      area += rect.width * rect.height;
      for (const tile of tilesOfRect(rect)) taken.add(tileIndex(map, tile.x, tile.y));
    }
    expect(taken.size).toBe(area);
  });

  it('are within the chase of their guards, and leave a camp at the mark alone', () => {
    const state = start();
    const names = [...GARDEN_PLACES, ...CITY_PARTS].map(({ name }) => name as string);
    expect(state.guardGroups.map(({ name }) => name).sort()).toEqual([...names].sort());
    for (const group of state.guardGroups) {
      expect(distance(CAMP_MARK, group), group.name).toBeGreaterThan(group.chaseLimit + 8);
      const own = state.units.filter(({ guardPost }) => guardPost?.group === group.name);
      expect(own.length).toBeGreaterThan(0);
      for (const one of own) expect(distance(one, group)).toBeLessThanOrEqual(group.chaseLimit);
    }
    // A building beyond the chase limit of every group would belong to none (D-23.5).
    const owned = names.flatMap((name) => buildingsOfOutpost(state, name));
    const stray = state.buildings.filter((one) => !owned.includes(one));
    expect(stray.map(({ type, x, y }) => `${type} ${x},${y}`)).toEqual([]);
    expect(owned).toHaveLength(state.buildings.length);
  });

  it('leave room for a camp centre near the middle of each garden while its buildings stand', () => {
    const state = start();
    state.units = [];
    const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
    for (const { middle: at } of GARDEN_PLACES) {
      Object.assign(camp, middle(at));
      expect(checkDeploy(state, camp.id)?.fits).toBe(true);
    }
  });

  it('keep the radar from calling the guards of a garden to the city, or to another', () => {
    const { guardGroups } = start();
    const isCity = (name: string) => CITY_PARTS.some((part) => part.name === name);
    for (const one of guardGroups) {
      for (const other of guardGroups) {
        if (one === other || (isCity(one.name) && isCity(other.name))) continue;
        const apart = distance(one, other);
        expect(apart, `${one.name}, ${other.name}`).toBeGreaterThan(VALUES.guardCalls.range);
      }
    }
  });
});
