import { describe, expect, it } from 'vitest';
import { middleOf } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { COLLATERAL, COLLATERAL_HARDER } from '../scenarios/collateral';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import {
  CAMP_MARK,
  COLLATERAL_MAP,
  EAST_FIELD,
  EAST_WAY,
  NORTH_FIELD,
  NORTH_PATROL_WAY,
  RIDGE,
  SOUTH_FIELD,
  SOUTH_PATROL_WAY,
  SOUTH_WAY,
  TOWER,
} from './collateral-map';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isReached,
} from './map-checks';
import { objectTiles, tileAt, tileIndex, TileKind, type TilePosition } from './map-data';

const map = loadMap(COLLATERAL_MAP, 200);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;
const { construction, buildings, collateral } = VALUES;

const tileOf = ({ x, y }: TilePosition) => ({ x: Math.floor(x), y: Math.floor(y) });
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const shelters = map.objects.map((object) =>
  objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
);
const mark = tileOf(CAMP_MARK);
const start = () => createMission({ scenario: COLLATERAL, seed: 1 });
const startHarder = () => createMission({ scenario: COLLATERAL_HARDER, seed: 1 });

/** Every tile on which a mobile camp could deploy. */
const deployable = (() => {
  const state = createMission({ scenario: { ...COLLATERAL, units: [] }, seed: 1 });
  const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
  return ground.filter(({ x, y }) => {
    Object.assign(camp, { x: x + 0.5, y: y + 0.5 });
    return checkDeploy(state, camp.id)?.fits;
  });
})();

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

/** The map with everything within so many tiles of some places closed. */
const without = (places: readonly TilePosition[], reach: number) => ({
  ...map,
  tiles: map.tiles.map((kind, i) => {
    const tile = { x: i % map.width, y: Math.floor(i / map.width) };
    return places.some((place) => distance(tile, place) <= reach) ? TileKind.Rock : kind;
  }),
});
const canReachRidge = (closed: ReturnType<typeof without>) =>
  isReached(closed, floodFill(closed, map.blueStart), RIDGE);

describe('the map of Collateral (AC-TUT-001.1, AC-ENC-004.2)', () => {
  it('has blue in the west and the tower in the middle', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(TOWER.x).toBeGreaterThan(map.width / 3);
    expect(TOWER.x).toBeLessThan((map.width * 2) / 3);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has two fields near the camp, and one behind the tower', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual([NORTH_FIELD, EAST_FIELD, SOUTH_FIELD]);
    for (const field of [NORTH_FIELD, SOUTH_FIELD]) {
      expect(distanceToRect(mark, field)).toBeLessThanOrEqual(12);
    }
  });

  it('has room for a camp and ice for a pump at the mark of the first goal', () => {
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0]) {
        expect(deployable).toContainEqual({ x: mark.x + dx, y: mark.y + dy });
      }
    }
    const reach = 1 + construction.range;
    const inArea = ({ x, y }: TilePosition) =>
      Math.abs(x - mark.x) <= reach && Math.abs(y - mark.y) <= reach;
    const pumps = connectedRegions(map, TileKind.Ice).map(boundingRect);
    expect(pumps.some(({ x, y }) => inArea({ x, y }) && inArea({ x: x + 1, y: y + 1 }))).toBe(true);
    const free = ground.filter(
      (tile) => inArea(tile) && tileAt(map, tile.x, tile.y) === TileKind.Ground,
    );
    expect(free.length).toBeGreaterThan(200);
  });

  it('has that place in sight of the tower, and others out of its sight', () => {
    const { vision, size } = buildings.broadcastTower;
    // From the edge of the tower to the nearest tile of the camp centre.
    const rect = { x: TOWER.x, y: TOWER.y, ...size };
    const isSeen = (middle: TilePosition) =>
      distanceToRect({ x: middle.x + 1, y: middle.y }, rect) <= vision;
    expect(isSeen(mark)).toBe(true);
    expect(deployable.some((middle) => !isSeen(middle) && distance(middle, mark) < 8)).toBe(true);
  });

  it('has the road on open ground', () => {
    for (const { x, y } of map.tracks.flat()) {
      expect(tileAt(map, Math.floor(x), Math.floor(y))).toBe(TileKind.Ground);
    }
  });

  it.each([
    ['normal', start],
    ['harder', startHarder],
  ])('has everybody on free tiles, and the buildings on open ground, %s', (_, make) => {
    const state = make();
    // A deployed mech blocks its own tile.
    const walking = state.units.filter(({ deployed }) => !deployed);
    expect(walking.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
    for (const { type, x, y } of state.buildings) {
      const { width, height } = buildings[type].size;
      for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
          expect(tileAt(map, x + dx, y + dy), type).toBe(TileKind.Ground);
        }
      }
    }
  });
});

describe('the ridge of the tower (AC-ENC-004.2)', () => {
  it('has two ways in, and no other', () => {
    expect(canReachRidge(without([], 0))).toBe(true);
    expect(canReachRidge(without([SOUTH_WAY], 6))).toBe(true);
    expect(canReachRidge(without([EAST_WAY], 6))).toBe(true);
    expect(canReachRidge(without([SOUTH_WAY, EAST_WAY], 6))).toBe(false);
  });

  it.each([
    ['normal', start],
    ['harder', startHarder],
  ])('has walls and a turret at each way, which leave it open, %s', (_, make) => {
    const state = make();
    for (const way of [SOUTH_WAY, EAST_WAY]) {
      const near = state.buildings.filter((one) => distance(middleOf(one), way) < 8);
      const types = near.map(({ type }) => type);
      expect(types).toContain('wall');
      expect(types).toContain('gunTurret');
      const path = findPath(state.blocked, way, RIDGE);
      expect(path.at(-1)).toEqual(RIDGE);
      expect(path.length).toBeLessThan(25);
    }
  });

  it.each([
    ['normal', start],
    ['harder', startHarder],
  ])('has every building within the chase of its guards, %s', (_, make) => {
    const state = make();
    const { chaseLimit } = collateral.guards;
    for (const one of state.buildings) {
      expect(distance(middleOf(one), RIDGE), one.type).toBeLessThanOrEqual(chaseLimit);
    }
    // They leave a camp at the mark alone.
    expect(distance(CAMP_MARK, RIDGE)).toBeGreaterThan(chaseLimit);
  });
});

describe('the ways of the patrols (AC-WAR-004.2)', () => {
  it.each([
    ['south', SOUTH_PATROL_WAY],
    ['north', NORTH_PATROL_WAY],
  ])('go straight over open ground from place to place in the %s', (_, way) => {
    const { blocked } = startHarder();
    way.forEach((to, index) => {
      const from = way.at(index - 1) as TilePosition;
      const steps = Math.ceil(distance(from, to) * 4);
      for (let i = 0; i <= steps; i++) {
        const x = Math.floor(from.x + 0.5 + ((to.x - from.x) * i) / steps);
        const y = Math.floor(from.y + 0.5 + ((to.y - from.y) * i) / steps);
        expect(isBlocked(blocked, x, y), `${x}, ${y}`).toBe(false);
      }
    });
  });

  it('stay out of what a patrol notices from a camp at the mark', () => {
    const reach = 1 + collateral.patrol.alertRange;
    for (const place of [...SOUTH_PATROL_WAY, ...NORTH_PATROL_WAY]) {
      expect(distance(place, CAMP_MARK)).toBeGreaterThan(reach);
    }
  });
});

describe('the edges that El Mandato come from (AC-TUT-001.6)', () => {
  it.each([
    ['north', ({ y }: TilePosition) => y === 0],
    ['east', ({ x }: TilePosition) => x === map.width - 1],
    ['south', ({ y }: TilePosition) => y === map.height - 1],
  ])('leave a part of the %s that no camp at the mark sees', (_, isEdge) => {
    const open = ground.filter(isEdge);
    expect(open.length).toBeGreaterThan(10);
    // A gun turret sees the furthest, from the end of the area.
    const sight = 1 + construction.range + buildings.gunTurret.vision;
    const unseen = open.filter(
      ({ x, y }) => Math.abs(x - mark.x) > sight || Math.abs(y - mark.y) > sight,
    );
    expect(unseen.length).toBeGreaterThan(10);
  });

  it('lead the waves up the way on their side', () => {
    const state = start();
    const passes = (from: TilePosition, way: TilePosition) =>
      findPath(state.blocked, from, RIDGE).some((tile) => distance(tile, way) < 6);
    const south = { x: 66, y: map.height - 1 };
    const east = { x: map.width - 1, y: 20 };
    expect([passes(south, SOUTH_WAY), passes(south, EAST_WAY)]).toEqual([true, false]);
    expect([passes(east, SOUTH_WAY), passes(east, EAST_WAY)]).toEqual([false, true]);
  });
});

describe('the shelters of Collateral (AC-MAP-004.5)', () => {
  it('are at most 20 tiles of walking from any place there is', () => {
    const walks = walksTo(shelters.flat());
    const far = ground.filter(({ x, y }) => (walks[tileIndex(map, x, y)] as number) > FURTHEST);
    expect(far).toEqual([]);
  });

  it('have room for all units of the start that a flare hurts', () => {
    const light = start().units.filter(
      ({ faction, type }) => faction === 'blue' && !['mobileCamp', 'mainTank'].includes(type),
    );
    expect(light).toHaveLength(4);
    // One unit on each tile.
    for (const tiles of shelters) expect(tiles.length).toBeGreaterThanOrEqual(light.length);
  });
});
