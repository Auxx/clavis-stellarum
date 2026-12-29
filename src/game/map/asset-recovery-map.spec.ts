import { describe, expect, it } from 'vitest';
import { middleOf } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { buildingsOfOutpost } from '../enemy/guards';
import { createMission } from '../mission';
import { findPath } from '../path/find-path';
import { ASSET_RECOVERY, ASSET_RECOVERY_HARDER } from '../scenarios/asset-recovery';
import { guardsOfSettlement } from '../story/asset-recovery';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, type Point } from '../units/unit';
import { VALUES } from '../values';
import {
  ASSET_RECOVERY_MAP,
  CAMP_MARK,
  EAST_FIELD,
  EAST_NEST,
  MIDDLE_FIELD,
  MIDDLE_ICE,
  SETTLEMENTS,
  SHINSEI_CAMP,
  SOUTH_FIELD,
  SOUTH_NEST,
  WEST_FIELD,
  WEST_ICE,
} from './asset-recovery-map';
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

const map = loadMap(ASSET_RECOVERY_MAP, 200);
const { construction, buildings, units } = VALUES;

const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const mark = { x: Math.floor(CAMP_MARK.x), y: Math.floor(CAMP_MARK.y) };
const start = (scenario = ASSET_RECOVERY) => createMission({ scenario, seed: 1 });
const { blocked } = start();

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

describe('the map of Asset recovery (AC-WAR-006.2)', () => {
  it('is a jungle, with blue in the west and Shinsei in the east', () => {
    expect(map.jungle).toBe(true);
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(SHINSEI_CAMP.x).toBeGreaterThan((map.width * 3) / 4);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    const open = map.tiles.filter((kind) => kind !== TileKind.Rock && kind !== TileKind.Thicket);
    expect(ground).toHaveLength(open.length);
  });

  it('has its largest field at the start and three others, and ice in two places', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    const places = [WEST_FIELD, SOUTH_FIELD, MIDDLE_FIELD, EAST_FIELD];
    expect(fields).toHaveLength(places.length);
    expect(fields.map(boundingRect)).toEqual(expect.arrayContaining(places));
    const largest = fields.reduce((a, b) => (b.length > a.length ? b : a));
    expect(boundingRect(largest)).toEqual(WEST_FIELD);
    expect(distanceToRect(mark, WEST_FIELD)).toBeLessThanOrEqual(12);
    const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
    expect(ice).toHaveLength(2);
    expect(ice).toEqual(expect.arrayContaining([WEST_ICE, MIDDLE_ICE]));
    expect(distanceToRect(mark, WEST_ICE)).toBeLessThanOrEqual(construction.range);
  });

  it('has room for a camp at the mark of the first goal', () => {
    const state = start();
    state.units = [];
    const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        Object.assign(camp, { x: CAMP_MARK.x + dx, y: CAMP_MARK.y + dy });
        expect(checkDeploy(state, camp.id)?.fits).toBe(true);
      }
    }
    const reach = 1 + construction.range;
    const free = ground.filter(
      ({ x, y }) =>
        Math.abs(x - mark.x) <= reach &&
        Math.abs(y - mark.y) <= reach &&
        tileAt(map, x, y) === TileKind.Ground,
    );
    expect(free.length).toBeGreaterThan(200);
  });

  it('has two nests, out of sight of a camp at the mark', () => {
    expect(map.nests).toHaveLength(2);
    expect(map.nests).toEqual(expect.arrayContaining([SOUTH_NEST, EAST_NEST]));
    for (const nest of map.nests) expect(distance(nest, CAMP_MARK)).toBeGreaterThan(12);
  });
});

describe('the three settlements (AC-WAR-006.3 to 006.5)', () => {
  it('are farther and farther from the start', () => {
    const walks = SETTLEMENTS.map(({ home }) => lengthOf(wayBetween(map.blueStart, home)));
    expect(walks).toEqual([...walks].sort((a, b) => a - b));
  });

  it('cannot be walked through', () => {
    for (const { name, houses } of SETTLEMENTS) {
      const open = tilesOfRect(houses).filter((tile) => isReached(map, reached, tile));
      // Only the corners that the houses leave free.
      expect(open.length, name).toBe(3);
      expect(map.objects).toContainEqual({ kind: 'settlement', x: houses.x, y: houses.y });
    }
  });

  it('are out of sight of the ways between the other places, also for a scout vehicle', () => {
    const places = [
      { name: 'start', at: map.blueStart },
      { name: 'camp', at: { x: SHINSEI_CAMP.x - 9, y: SHINSEI_CAMP.y } },
      ...SETTLEMENTS.map(({ name, home }) => ({ name, at: home })),
    ];
    // Vision reaches half a tile further, from the middle of a tile.
    const sight = units.scoutVehicle.vision + 1;
    for (const { name, houses } of SETTLEMENTS) {
      const others = places.filter((place) => place.name !== name);
      for (const [i, from] of others.entries()) {
        for (const to of others.slice(i + 1)) {
          const nearest = Math.min(
            ...wayBetween(from.at, to.at).flatMap((at) =>
              tilesOfRect(houses).map((tile) => distance(tile, at)),
            ),
          );
          expect(nearest, `${name} from ${from.name} to ${to.name}`).toBeGreaterThan(sight);
        }
      }
    }
  });

  it.each(SETTLEMENTS.map((one) => [one.name, one] as const))(
    'has two separate ways to the %s one',
    (_, { home }) => {
      const from = map.blueStart;
      // Closes the first way, but for its two ends.
      const middle = wayBetween(from, home).filter(
        (at) => distance(at, from) > 14 && distance(at, home) > 12,
      );
      expect(middle.length).toBeGreaterThan(0);
      const closed = {
        ...map,
        tiles: map.tiles.map((kind, i) => {
          const tile = { x: i % map.width, y: Math.floor(i / map.width) };
          return middle.some((at) => distance(tile, at) <= 2) ? TileKind.Rock : kind;
        }),
      };
      expect(isReached(closed, floodFill(closed, from), home)).toBe(true);
    },
  );
});

describe.each([ASSET_RECOVERY, ASSET_RECOVERY_HARDER])("Shinsei's places in $name", (scenario) => {
  it('has everybody on free tiles, and the buildings apart on the right ground', () => {
    const state = start(scenario);
    expect(state.units.filter((unit) => !isOnFreeTile(state, unit))).toEqual([]);
    expect(deepestOverlap(state.units)).toBe(0);
    const taken = new Set<number>();
    let area = 0;
    for (const { type, x, y } of state.buildings) {
      const rect = { x, y, ...buildings[type].size };
      expect(isFreeGround(map, rect), type).toBe(true);
      area += rect.width * rect.height;
      for (const tile of tilesOfRect(rect)) taken.add(tileIndex(map, tile.x, tile.y));
    }
    expect(taken.size).toBe(area);
  });

  it('are within the chase of their guards, and leave a camp at the mark alone', () => {
    const state = start(scenario);
    const groups = [CAMP_GUARDS, ...SETTLEMENTS.map(guardsOfSettlement)];
    expect(state.guardGroups.map(({ name }) => name).sort()).toEqual([...groups].sort());
    for (const group of state.guardGroups) {
      expect(distance(CAMP_MARK, group), group.name).toBeGreaterThan(group.chaseLimit + 8);
      const own = state.units.filter(({ guardPost }) => guardPost?.group === group.name);
      expect(own.length).toBeGreaterThan(0);
      for (const one of own) expect(distance(one, group)).toBeLessThanOrEqual(group.chaseLimit);
    }
    // A building beyond the chase limit of every group would belong to none (D-23.5).
    const owned = groups.flatMap((name) => buildingsOfOutpost(state, name));
    expect(owned).toHaveLength(state.buildings.length);
    for (const building of buildingsOfOutpost(state, CAMP_GUARDS)) {
      expect(distance(middleOf(building), SHINSEI_CAMP)).toBeLessThan(15);
    }
  });

  it('leave the east edge open, with a way to the mark', () => {
    const { blocked } = start(scenario);
    const edge = ground.filter(({ x }) => x === map.width - 1);
    expect(edge.length).toBeGreaterThan(5);
    for (const tile of edge) {
      const end = findPath(blocked, tile, mark).at(-1) ?? tile;
      expect(distance(end, CAMP_MARK)).toBeLessThan(2);
    }
  });
});
