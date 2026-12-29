import { describe, expect, it } from 'vitest';
import { middleOf } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { buildingsOfOutpost } from '../enemy/guards';
import { createMission } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { SHORT_SUPPLY } from '../scenarios/short-supply';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { guardsOfRefinery, PATROLS } from '../story/short-supply';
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
  EAST_NEST,
  HARVESTED_FIELDS,
  MIDDLE_FIELD,
  MIDDLE_ICE,
  REFUGE,
  SHINSEI_CAMP,
  SHORT_SUPPLY_MAP,
  SOUTH_NEST,
  WEST_FIELD,
  WEST_ICE,
} from './short-supply-map';

const map = loadMap(SHORT_SUPPLY_MAP, 200);
const { construction, buildings } = VALUES;

const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const mark = { x: Math.floor(CAMP_MARK.x), y: Math.floor(CAMP_MARK.y) };
const start = () => createMission({ scenario: SHORT_SUPPLY, seed: 1 });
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

describe('the map of Short supply (AC-WAR-008.2)', () => {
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

  it('has three fields of Shinsei, two for the player, and ice in two places', () => {
    const fields = connectedRegions(map, TileKind.Substrate).map(boundingRect);
    const places = [WEST_FIELD, MIDDLE_FIELD, ...HARVESTED_FIELDS.map(({ field }) => field)];
    expect(fields).toHaveLength(places.length);
    expect(fields).toEqual(expect.arrayContaining(places));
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

describe("the three fields of Shinsei's (AC-WAR-008.2, AC-WAR-008.6)", () => {
  /** Beside the refinery, because nobody can walk onto a building. */
  const beside = ({ x, y }: TilePosition) => ({ x: x - 1, y });

  it('are farther and farther from the start, and the camp is the farthest', () => {
    const places = [...HARVESTED_FIELDS.map(({ refinery }) => beside(refinery)), REFUGE];
    const walks = places.map((place) => lengthOf(wayBetween(map.blueStart, place)));
    expect(walks).toEqual([...walks].sort((a, b) => a - b));
  });

  it.each(HARVESTED_FIELDS.map((one) => [one.name, one] as const))(
    'has two separate ways to the %s refinery',
    (_, { refinery }) => {
      const from = map.blueStart;
      const to = beside(refinery);
      // Closes the first way, but for its two ends.
      const middle = wayBetween(from, to).filter(
        (at) => distance(at, from) > 14 && distance(at, to) > 12,
      );
      expect(middle.length).toBeGreaterThan(0);
      const closed = {
        ...map,
        tiles: map.tiles.map((kind, i) => {
          const tile = { x: i % map.width, y: Math.floor(i / map.width) };
          return middle.some((at) => distance(tile, at) <= 2) ? TileKind.Rock : kind;
        }),
      };
      expect(isReached(closed, floodFill(closed, from), to)).toBe(true);
    },
  );

  it('have patrols at two of them, on a free and straight way between field and refinery', () => {
    const { guardGroups } = start();
    PATROLS.forEach((name, index) => {
      const way = guardGroups.find((group) => group.name === name)?.patrol?.way ?? [];
      const { field, refinery } = HARVESTED_FIELDS[index + 1] as (typeof HARVESTED_FIELDS)[1];
      expect(way.length).toBeGreaterThan(2);
      way.forEach((from, i) => {
        const to = way[(i + 1) % way.length] ?? from;
        expect(from.x).toBeGreaterThan(field.x + field.width);
        expect(from.x).toBeLessThan(refinery.x);
        for (let share = 0; share <= 1; share += 0.05) {
          const x = Math.floor(from.x + (to.x - from.x) * share);
          const y = Math.floor(from.y + (to.y - from.y) * share);
          expect(isBlocked(blocked, x, y), `${name} ${x},${y}`).toBe(false);
        }
      });
    });
  });
});

describe("Shinsei's places in Short supply", () => {
  it('has everybody on free tiles, and the buildings apart on the right ground', () => {
    const state = start();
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
    const state = start();
    const garrisons = [CAMP_GUARDS, ...HARVESTED_FIELDS.map(guardsOfRefinery)];
    const groups = [...garrisons, ...PATROLS];
    expect(state.guardGroups.map(({ name }) => name).sort()).toEqual([...groups].sort());
    for (const group of state.guardGroups) {
      expect(distance(CAMP_MARK, group), group.name).toBeGreaterThan(group.chaseLimit + 8);
      const own = state.units.filter(({ guardPost }) => guardPost?.group === group.name);
      expect(own.length).toBeGreaterThan(0);
      for (const one of own) expect(distance(one, group)).toBeLessThanOrEqual(group.chaseLimit);
    }
    // A building beyond the chase limit of every group would belong to none (D-23.5).
    const owned = garrisons.flatMap((name) => buildingsOfOutpost(state, name));
    expect(owned).toHaveLength(state.buildings.length);
    for (const building of buildingsOfOutpost(state, CAMP_GUARDS)) {
      expect(distance(middleOf(building), SHINSEI_CAMP)).toBeLessThan(15);
    }
  });

  it('leave open ground round the refuge in the camp', () => {
    expect(distance(REFUGE, SHINSEI_CAMP)).toBeLessThan(3);
    const near = all.filter((tile) => distance(tile, REFUGE) <= 4);
    for (const { x, y } of near) expect(isBlocked(blocked, x, y)).toBe(false);
  });
});
