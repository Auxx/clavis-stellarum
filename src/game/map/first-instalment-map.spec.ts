import { describe, expect, it } from 'vitest';
import { announceFlare, flareStatus } from '../economy/flares';
import { createMission, type MissionState } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { FIRST_INSTALMENT } from '../scenarios/first-instalment';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import { createUnit, type Point } from '../units/unit';
import { VALUES, WEAPON_TYPES } from '../values';
import {
  AMBUSH,
  FIRST_INSTALMENT_MAP,
  NEST,
  RIDGE,
  RIG,
  RIG_NORTH,
  RIG_SIDE,
  VALLEY,
} from './first-instalment-map';
import { loadMap } from './load-map';
import { distance, distanceToRect, floodFill, isReached } from './map-checks';
import { isInShelter, objectTiles, tileIndex, TileKind, type TilePosition } from './map-data';

const map = loadMap(FIRST_INSTALMENT_MAP, 0);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;
const start = (): MissionState => createMission({ scenario: FIRST_INSTALMENT, seed: 1 });
/** With the rig in its place. */
const grid = start().blocked;
const PLAYERS = FIRST_INSTALMENT.units.filter(({ faction }) => faction === 'blue');
const SLAB = start().units.find(({ type }) => type === 'slab') as Point;

const tileOf = ({ x, y }: Point): TilePosition => ({ x: Math.floor(x), y: Math.floor(y) });
const reached = floodFill(map, map.blueStart);
const isInValley = (tile: TilePosition) => distanceToRect(tile, VALLEY) === 0;
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const free = all.filter(({ x, y }) => !isBlocked(createBlockedGrid(map), x, y));
const ground = free.filter((tile) => isReached(map, reached, tile));

/**
 * Overhangs that stand side by side are one shelter. Each is the numbers of its objects on the map.
 */
const SHELTERS = [[0, 1], [2, 3], [4], [5], [6], [7, 8]].map((objects) =>
  objects
    .flatMap((i) => objectTiles(map.objects[i] ?? { kind: 'wreck', x: 0, y: 0 }))
    .filter(({ kind }) => kind === TileKind.Shelter),
);

/** How far every tile is from the nearest of some tiles, walking straight and diagonally. */
function walksTo(tiles: readonly TilePosition[]): number[] {
  const walks = map.tiles.map(() => Infinity);
  for (const { x, y } of tiles) walks[tileIndex(map, x, y)] = 0;
  const queue = new Set(tiles.map(({ x, y }) => tileIndex(map, x, y)));
  // Every tile that gets nearer is looked at again, also while looping.
  for (const from of queue) {
    queue.delete(from);
    const x = from % map.width;
    const y = Math.floor(from / map.width);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        // No cutting of corners.
        if (isBlocked(grid, x + dx, y + dy) || isBlocked(grid, x + dx, y)) continue;
        if (isBlocked(grid, x, y + dy)) continue;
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

describe('the map of mission 2 (AC-TUT-001.1)', () => {
  it('has blue in the west, the rig east of it, and the ridge east of that', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(RIG.x).toBeGreaterThan(map.blueStart.x + FURTHEST);
    expect(RIDGE.x).toBeGreaterThan(RIG.x);
    expect(isInShelter(map, RIDGE)).toBe(false);
    for (const place of [RIDGE, RIG_SIDE, RIG_NORTH, AMBUSH, NEST]) {
      expect(isReached(map, reached, tileOf(place))).toBe(true);
    }
  });

  it('has a nest north of the rig, where the script sends packs from', () => {
    expect(map.nests).toEqual([NEST]);
    expect(NEST.y).toBeLessThan(RIG.y - VALUES.buildings.surveyRig.vision);
  });

  it('has a wreck beside the rig for the flare (AC-TUT-003.4)', () => {
    expect(map.objects[4]?.kind).toBe('wreck');
    const walk = walksTo(SHELTERS[2] ?? [])[tileIndex(map, 55, 24)];
    expect(walk).toBeLessThan(8);
  });

  it('has only ways to the rig that lead past where the first pack attacks', () => {
    const near = (x: number, y: number) =>
      distance({ x: x + 0.5, y: y + 0.5 }, AMBUSH) <= VALUES.firstInstalment.firstPack.near;
    const without = floodFill(map, map.blueStart, near);
    expect(isReached(map, without, tileOf(RIG_SIDE))).toBe(false);
    expect(isReached(map, without, map.blueStart)).toBe(true);
    // Nobody has found the deposit yet when it comes.
    expect(distance(AMBUSH, RIG)).toBeGreaterThan(VALUES.firstInstalment.depositNear);
  });

  it('has a way past the slab that stays more than 2 tiles away from it', () => {
    const { provokeRange } = VALUES.slabs;
    for (const to of [RIG_SIDE, RIG_NORTH]) {
      const corners = findPath(grid, map.blueStart, tileOf(to));
      expect(corners.at(-1)).toEqual(tileOf(to));
      // The path has only its corners, so look at ten places on each tile between them too.
      const path = corners.flatMap((corner, i) => {
        const from = corners[i - 1] ?? map.blueStart;
        const steps = Math.ceil(distance(from, corner) * 10);
        return Array.from({ length: steps + 1 }, (_, step) => ({
          x: from.x + ((corner.x - from.x) * step) / Math.max(steps, 1),
          y: from.y + ((corner.y - from.y) * step) / Math.max(steps, 1),
        }));
      });
      for (const { x, y } of path) {
        const apart = distance({ x: x + 0.5, y: y + 0.5 }, SLAB);
        expect(apart).toBeGreaterThan(provokeRange + 1);
      }
      // It is beside the way, where the player sees it.
      const nearest = Math.min(...path.map((tile) => distance(tile, SLAB)));
      expect(nearest).toBeLessThan(VALUES.units.rifleInfantry.vision);
    }
  });

  it('lets all units walk past the slab with one order, without provoking it', () => {
    const state = start();
    const unitIds = state.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
    const command = { type: 'move', faction: 'blue', unitIds, x: 40.5, y: 24.5 } as const;
    const slab = state.units.find(({ type }) => type === 'slab');
    const passed = () =>
      state.units.every(({ faction, x }) => faction !== 'blue' || x > SLAB.x + 5);
    runTicks(state, 1, [{ tick: 1, command }]);
    for (let left = 1000; left > 0 && !passed(); left--) {
      runTicks(state, 1);
      expect(slab?.grazing?.mood).toBe('calm');
    }
    expect(passed()).toBe(true);
  });
});

describe('the edges of the map of mission 2 (AC-TUT-001.6)', () => {
  const edge = (x: number) => ground.filter((tile) => tile.x === x);

  it('have a way in from the west that nobody at the start sees', () => {
    const furthestSight = VALUES.units.scoutVehicle.vision + 1;
    expect(edge(0).length).toBeGreaterThan(0);
    for (const { dx, dy } of PLAYERS) {
      const unit = { x: map.blueStart.x + dx, y: map.blueStart.y + dy };
      for (const tile of edge(0)) expect(distance(tile, unit)).toBeGreaterThan(furthestSight);
    }
  });

  it('have two ways in from the east, of which no unit sees both', () => {
    const rows = edge(map.width - 1).map(({ y }) => y);
    const gap = Math.max(...rows.slice(1).map((y, i) => y - (rows[i] as number)));
    const sight = VALUES.units.scoutVehicle.vision + 0.5;
    expect(gap).toBeGreaterThan(1);
    const north = rows.find((y, i) => (rows[i + 1] ?? 0) - y === gap) as number;
    const reach = ground.filter(({ x, y }) => {
      const sees = (row: number) => distance({ x, y }, { x: map.width - 1, y: row }) <= sight;
      return sees(north) && sees(north + gap);
    });
    expect(reach).toEqual([]);
  });
});

describe('the camp behind the ridge (AC-TUT-003.6)', () => {
  const valley = free.filter((tile) => !isReached(map, reached, tile));

  it('is in a valley that nobody can get to, and the only such ground', () => {
    expect(valley.length).toBeGreaterThan(0);
    expect(valley.every(isInValley)).toBe(true);
    // All of it is in one piece, and smaller than the rest, so that no arrival appears in it.
    const from = valley[0] as TilePosition;
    const camp = floodFill(map, from);
    expect(valley.every((tile) => isReached(map, camp, tile))).toBe(true);
    expect(valley.length).toBeLessThan(ground.length / 2);
  });

  it('is out of range of every place that can be reached', () => {
    // Nobody has artillery in this mission, or can make it.
    const weapons = WEAPON_TYPES.filter((weapon) => weapon !== 'artillery');
    const furthestShot = Math.max(...weapons.map((weapon) => VALUES.weapons[weapon].range));
    const state = start();
    expect(state.canMake.units).toEqual([]);
    expect(state.units.some(({ type }) => type === 'artillery')).toBe(false);
    const things = [...state.bystanders.map(tileOf), ...valley];
    for (const tile of ground) {
      const nearest = Math.min(...things.map((thing) => distance(thing, tile)));
      // A tile more, because units can stand anywhere on theirs.
      if (nearest <= furthestShot + 0.5) expect.fail(`${tile.x}, ${tile.y}: ${nearest}`);
    }
  });

  it('is seen by nobody who has not reached the ridge', () => {
    const { ridgeNear } = VALUES.firstInstalment;
    const state = start();
    const sight = VALUES.units.scoutVehicle.vision + 0.5;
    const camp = [
      ...state.bystanders.map(tileOf),
      ...state.buildings
        .filter(({ faction }) => faction === 'red')
        .flatMap(({ type, x, y }) => {
          const { width, height } = VALUES.buildings[type].size;
          return Array.from({ length: width * height }, (_, i) => ({
            x: x + (i % width),
            y: y + Math.floor(i / width),
          }));
        }),
    ];
    const before = ground.filter(
      ({ x, y }) => distance({ x: x + 0.5, y: y + 0.5 }, RIDGE) > ridgeNear + 1,
    );
    const seen = before.filter((tile) => camp.some((thing) => distance(tile, thing) <= sight));
    expect(seen).toEqual([]);
  });
});

describe('the shelters of mission 2 (AC-MAP-004.5)', () => {
  const walks = SHELTERS.map(walksTo);
  const toShelter = ({ x, y }: TilePosition) =>
    Math.min(...walks.map((one) => one[tileIndex(map, x, y)] as number));
  const outside = ground.filter(({ x, y }) => !isBlocked(grid, x, y));
  const furthest = outside.reduce((a, b) => (toShelter(b) > toShelter(a) ? b : a));

  it('are at most 20 tiles of walking from any place there is', () => {
    expect(SHELTERS.flat()).toHaveLength(map.tiles.filter((k) => k === TileKind.Shelter).length);
    const tooFar = outside.filter((tile) => toShelter(tile) > FURTHEST);
    expect(tooFar).toEqual([]);
  });

  it('can be reached by the slowest unit within the warning, from the furthest place', () => {
    const state = createMission({ scenario: { ...FIRST_INSTALMENT, units: [] }, seed: 1 });
    const index = walks.findIndex(
      (one) => one[tileIndex(map, furthest.x, furthest.y)] === toShelter(furthest),
    );
    const from = walksTo([furthest]);
    const tile = (SHELTERS[index] ?? []).reduce((a, b) =>
      (from[tileIndex(map, b.x, b.y)] as number) < (from[tileIndex(map, a.x, a.y)] as number)
        ? b
        : a,
    );
    const squad = createUnit(state, 'rocketInfantry', 'blue', furthest.x + 0.5, furthest.y + 0.5);
    announceFlare(state);
    const order = { type: 'move', faction: 'blue', unitIds: [squad.id] } as const;
    const command = { ...order, x: tile.x + 0.5, y: tile.y + 0.5 };
    runTicks(state, 1, [{ tick: 1, command }]);
    while (flareStatus(state).phase === 'coming') runTicks(state, 1);
    expect(isInShelter(map, squad)).toBe(true);
  });

  it.each(SHELTERS.map((_, i) => i))('have room for all units of the mission: %i', (index) => {
    const state = start();
    state.units = state.units.filter(({ faction }) => faction === 'blue');
    const tiles = SHELTERS[index] ?? [];
    expect(tiles.length).toBeGreaterThanOrEqual(PLAYERS.length);
    // No pack comes after those who stand on the way to the rig.
    state.story = null;
    // Spread over the shade, from one end to the other.
    const step = (tiles.length - 1) / (PLAYERS.length - 1);
    state.units.forEach((unit, i) => {
      const { x, y } = tiles[Math.round(i * step)] as TilePosition;
      const spot = { x: x + 0.5, y: y + 0.5 };
      Object.assign(unit, { ...spot, hold: spot });
    });
    // They push each other aside if they are too close.
    runTicks(state, 200);
    expect(state.units.filter((unit) => isInShelter(map, unit))).toHaveLength(PLAYERS.length);
    expect(deepestOverlap(state.units)).toBeLessThan(0.01);
  });
});
