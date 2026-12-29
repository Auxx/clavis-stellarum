import { describe, expect, it } from 'vitest';
import { middleOf } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { createMission } from '../mission';
import { findPath } from '../path/find-path';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from '../scenarios/hostile-takeover';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import {
  CAMP_MARK,
  DEPOSITS,
  EAST_FIELD,
  EAST_NEST,
  HOSTILE_TAKEOVER_MAP,
  MIDDLE_FIELD,
  SHINSEI_CAMP,
  SOUTH_FIELD,
  SOUTH_NEST,
  WEST_FIELD,
} from './hostile-takeover-map';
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
import { tileAt, tileIndex, TileKind, type TilePosition } from './map-data';

const map = loadMap(HOSTILE_TAKEOVER_MAP, 200);
const { construction, buildings, hostileTakeover } = VALUES;

const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const mark = { x: Math.floor(CAMP_MARK.x), y: Math.floor(CAMP_MARK.y) };
const start = (scenario = HOSTILE_TAKEOVER) => createMission({ scenario, seed: 1 });
/** Just south of the pump, where a unit can stand. */
const beside = ({ pump }: (typeof DEPOSITS)[number]) => ({ x: pump.x, y: pump.y + 2 });

/** Every tile on which a mobile camp could deploy, with Shinsei's buildings standing. */
const deployable = (() => {
  const state = start();
  state.units = [];
  const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
  return ground.filter(({ x, y }) => {
    Object.assign(camp, { x: x + 0.5, y: y + 0.5 });
    return checkDeploy(state, camp.id)?.fits;
  });
})();

describe('the map of Hostile takeover (AC-WAR-002.2)', () => {
  it('is a jungle, with blue in the west and Shinsei in the east', () => {
    expect(map.jungle).toBe(true);
    expect(map.dark).toBe(true);
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(SHINSEI_CAMP.x).toBeGreaterThan((map.width * 3) / 4);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    const open = map.tiles.filter((kind) => kind !== TileKind.Rock && kind !== TileKind.Thicket);
    expect(ground).toHaveLength(open.length);
  });

  it('has its largest field at the start, and three others', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual(
      expect.arrayContaining([WEST_FIELD, SOUTH_FIELD, MIDDLE_FIELD, EAST_FIELD]),
    );
    expect(fields).toHaveLength(4);
    const largest = fields.reduce((a, b) => (b.length > a.length ? b : a));
    expect(boundingRect(largest)).toEqual(WEST_FIELD);
    expect(distanceToRect(mark, WEST_FIELD)).toBeLessThanOrEqual(12);
  });

  it('has room for a camp at the mark of the first goal', () => {
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        expect(deployable).toContainEqual({ x: mark.x + dx, y: mark.y + dy });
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
    expect(map.nests).toEqual(expect.arrayContaining([SOUTH_NEST, EAST_NEST]));
    expect(map.nests).toHaveLength(2);
    for (const nest of map.nests) expect(distance(nest, CAMP_MARK)).toBeGreaterThan(12);
  });
});

describe('the three ice deposits (AC-WAR-002.3)', () => {
  it('are all the ice there is, from near to far', () => {
    const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
    expect(ice).toHaveLength(3);
    expect(ice).toEqual(expect.arrayContaining(DEPOSITS.map((deposit) => deposit.ice)));
    const { blocked } = start();
    const walks = DEPOSITS.map((deposit) => {
      const way = [map.blueStart, ...findPath(blocked, map.blueStart, beside(deposit))];
      return way.reduce((sum, at, i) => sum + distance(at, way[i - 1] ?? at), 0);
    });
    expect(walks).toEqual([...walks].sort((a, b) => a - b));
  });

  it('are too far from the mark for a pump of the first camp', () => {
    for (const { ice } of DEPOSITS) {
      expect(distanceToRect(mark, ice)).toBeGreaterThan(1 + construction.range);
    }
  });

  it.each(DEPOSITS.map((deposit) => [deposit.name, deposit] as const))(
    'has two separate ways to the %s one',
    (_, deposit) => {
      const from = map.blueStart;
      const to = beside(deposit);
      const path = [from, ...findPath(start().blocked, from, to)];
      // Closes the first way, but for its two ends.
      const steps = path.slice(1).flatMap((next, i) => {
        const last = path[i] ?? next;
        const count = Math.ceil(distance(last, next));
        return Array.from({ length: count + 1 }, (_, step) => ({
          x: last.x + ((next.x - last.x) * step) / count,
          y: last.y + ((next.y - last.y) * step) / count,
        }));
      });
      const middle = steps.filter((at) => distance(at, from) > 14 && distance(at, to) > 12);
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

  it('have room near each for a camp whose area reaches the ice', () => {
    for (const { name, ice } of DEPOSITS) {
      const near = deployable.filter((tile) => distanceToRect(tile, ice) <= construction.range - 2);
      expect(near.length, name).toBeGreaterThan(5);
    }
  });
});

describe.each([HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER])(
  "Shinsei's places in $name",
  (scenario) => {
    it('has everybody on free tiles, and the buildings apart on the right ground', () => {
      const state = start(scenario);
      expect(state.units.filter((unit) => !isOnFreeTile(state, unit))).toEqual([]);
      expect(deepestOverlap(state.units)).toBe(0);
      const taken = new Set<number>();
      let area = 0;
      for (const { type, x, y } of state.buildings) {
        const { size } = buildings[type];
        area += size.width * size.height;
        if (type !== 'waterPump') expect(isFreeGround(map, { x, y, ...size }), type).toBe(true);
        for (let dy = 0; dy < size.height; dy++) {
          for (let dx = 0; dx < size.width; dx++) {
            const kind = tileAt(map, x + dx, y + dy);
            if (type === 'waterPump') expect(kind).toBe(TileKind.Ice);
            taken.add(tileIndex(map, x + dx, y + dy));
          }
        }
      }
      expect(taken.size).toBe(area);
    });

    it('are within the chase of their guards, and leave a camp at the mark alone', () => {
      const { pumpGuards, campGuards } = hostileTakeover;
      const state = start(scenario);
      for (const group of state.guardGroups) {
        const { chaseLimit } = group.name === 'camp' ? campGuards : pumpGuards;
        expect(distance(CAMP_MARK, group), group.name).toBeGreaterThan(chaseLimit + 8);
        const own = state.units.filter(({ guardPost }) => guardPost?.group === group.name);
        expect(own.length).toBeGreaterThan(0);
        for (const one of own) expect(distance(one, group)).toBeLessThanOrEqual(chaseLimit);
        // What nobody else guards from nearer by.
        const theirs = state.buildings.filter((one) =>
          state.guardGroups.every(
            (other) => distance(middleOf(one), group) <= distance(middleOf(one), other),
          ),
        );
        for (const one of theirs) {
          const { type } = one;
          expect(distance(middleOf(one), group), type).toBeLessThanOrEqual(chaseLimit);
        }
      }
    });

    it('leave the east edge open, and out of sight of a camp at the mark', () => {
      const edge = ground.filter(({ x }) => x === map.width - 1);
      expect(edge.length).toBeGreaterThan(5);
      const { blocked } = start(scenario);
      const end = (from: TilePosition) => findPath(blocked, from, mark).at(-1);
      for (const tile of edge) {
        expect(distance(end(tile) ?? tile, CAMP_MARK)).toBeLessThan(2);
      }
    });
  },
);
