import { describe, expect, it } from 'vitest';
import { checkDeploy } from '../buildings/deploy';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { loadMap } from './load-map';
import { boundingRect, connectedRegions, distance, floodFill, isReached } from './map-checks';
import {
  isInShelter,
  objectTiles,
  tileAt,
  tileIndex,
  TileKind,
  type TilePosition,
} from './map-data';
import {
  CAMP_MARK,
  CITY_PLACES,
  MIDDLE_FIELD,
  MIDDLE_ICE,
  NORTH_FIELD,
  NORTH_ICE,
  SHOCK_TREATMENT_MAP,
  WAITING_PLACES,
} from './shock-treatment-map';
import { CITY_SIZE } from './shinsei-city';

const map = loadMap(SHOCK_TREATMENT_MAP, 200);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5, AC-WAR-012.3). */
const FURTHEST = 20;
const SIDES = ['west', 'east'] as const;

const tileOf = ({ x, y }: TilePosition) => ({ x: Math.floor(x), y: Math.floor(y) });
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
/** The first row of the city. */
const CITY_TOP = Math.min(...CITY_PLACES.ways.map(({ middle }) => middle.y));

/** Shade that is next to each other counts as one shelter, of one or two objects. */
const shelters = (() => {
  const groups: TilePosition[][] = [];
  for (const object of map.objects) {
    const shade = objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter);
    if (shade.length === 0) continue;
    const beside = groups.find((group) =>
      group.some((one) => shade.some((other) => distance(one, other) <= 2)),
    );
    if (beside) beside.push(...shade);
    else groups.push([...shade]);
  }
  return groups;
})();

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
        const isShut =
          isBlocked(grid, x + dx, y + dy) ||
          isBlocked(grid, x + dx, y) ||
          isBlocked(grid, x, y + dy);
        if (isShut) continue;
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
const walkAt = (walks: readonly number[], place: TilePosition) => {
  const { x, y } = tileOf(place);
  return walks[tileIndex(map, x, y)] as number;
};

/** Sends units into a shelter, as the player would, and returns those that end up outside it. */
function leftOutside(shade: readonly TilePosition[], wanted: (unit: Unit) => boolean): string[] {
  const state = createMission({ scenario: SHOCK_TREATMENT, seed: 1 });
  state.units = state.units.filter((unit) => unit.faction === 'blue' && wanted(unit));
  state.guardGroups = [];
  state.buildings = [];
  state.units.forEach((unit, i) => {
    const { x, y } = shade[i] as TilePosition;
    const spot = { x: x + 0.5, y: y + 0.5 };
    Object.assign(unit, { ...spot, hold: spot });
  });
  // They push each other aside if they are too close.
  runTicks(state, 200);
  expect(deepestOverlap(state.units)).toBeLessThan(0.01);
  return state.units.filter((unit) => !isInShelter(map, unit)).map(({ type }) => type);
}

describe('the map of Shock treatment (AC-WAR-012.3)', () => {
  it('is sand, taller than wide, and no larger than it may be (AC-WAR-011.12, AC-WAR-011.13)', () => {
    expect(SHOCK_TREATMENT_MAP.jungle ?? SHOCK_TREATMENT_MAP.dark ?? false).toBe(false);
    expect(map.height).toBeGreaterThan(map.width);
    expect(map.width).toBeLessThanOrEqual(88);
    expect(map.height).toBeLessThanOrEqual(128);
  });

  it('has blue in the north and the city in the south, with thicket round it', () => {
    expect(map.blueStart.y).toBeLessThan(map.height / 4);
    expect(CITY_PLACES.headOffice.y).toBeGreaterThan((map.height * 3) / 4);
    for (let y = CITY_TOP; y < map.height; y++) {
      for (const x of [0, map.width - 1]) expect(tileAt(map, x, y)).toBe(TileKind.Thicket);
    }
    const width = CITY_SIZE.width + 2;
    const above = Array.from({ length: width }, (_, i) => tileAt(map, 23 + i, CITY_TOP - 1));
    expect(new Set(above)).toEqual(new Set([TileKind.Thicket, TileKind.Ground]));
  });

  it('has no ground that nobody can get to', () => {
    const blocked = new Set<TileKind>([TileKind.Rock, TileKind.Thicket]);
    expect(ground).toHaveLength(map.tiles.filter((kind) => !blocked.has(kind)).length);
  });

  it('has a field and ice at the start, and further ones half-way', () => {
    const fields = connectedRegions(map, TileKind.Substrate).map(boundingRect);
    expect(fields).toEqual([NORTH_FIELD, MIDDLE_FIELD]);
    const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
    expect(ice).toEqual([NORTH_ICE, MIDDLE_ICE]);
  });

  it('has room for the camp at its mark, with ice in reach', () => {
    const state = createMission({ scenario: { ...SHOCK_TREATMENT, units: [] }, seed: 1 });
    const camp = createUnit(state, 'mobileCamp', 'blue', CAMP_MARK.x, CAMP_MARK.y);
    expect(checkDeploy(state, camp.id)?.fits).toBe(true);
    const reach = 1 + VALUES.construction.range;
    // A pump of two by two on the nearest ice.
    expect(NORTH_ICE.x + 1).toBeLessThanOrEqual(Math.floor(CAMP_MARK.x) + reach);
    const free = ground.filter(
      (tile) =>
        tileAt(map, tile.x, tile.y) === TileKind.Ground &&
        Math.abs(tile.x + 0.5 - CAMP_MARK.x) <= reach &&
        Math.abs(tile.y + 0.5 - CAMP_MARK.y) <= reach,
    );
    expect(free.length).toBeGreaterThan(200);
  });

  it('has the units on free tiles', () => {
    const state = createMission({ scenario: SHOCK_TREATMENT, seed: 1 });
    expect(state.units.filter((unit) => !isOnFreeTile(state, unit))).toEqual([]);
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('has two ways into the city, from the north-west and the north-east, about equally long', () => {
    expect(CITY_PLACES.ways.map(({ side }) => side)).toEqual([...SIDES]);
    const walks = walksTo([tileOf(CAMP_MARK)]);
    const [west, east] = CITY_PLACES.ways.map(({ middle }) => walkAt(walks, middle));
    expect(Math.abs((west as number) - (east as number))).toBeLessThan(5);
    const [first, second] = CITY_PLACES.ways.map(({ middle }) => middle.x);
    expect(first).toBeLessThan(map.width / 2);
    expect(second).toBeGreaterThan(map.width / 2);
  });
});

describe('the shelters of Shock treatment (AC-MAP-004.5)', () => {
  it('are at most 20 tiles of walking from any place before the city', () => {
    const walks = walksTo(shelters.flat());
    const before = ground.filter(({ y }) => y < CITY_TOP);
    expect(before.filter((tile) => walkAt(walks, tile) > FURTHEST)).toEqual([]);
  });

  it.each(shelters.map((_, i) => i))(
    'have room for all units of the start that a flare hurts: number %i',
    (index) => {
      const light = (type: Unit['type']) => !['mobileCamp', 'mainTank'].includes(type);
      expect(leftOutside(shelters[index] ?? [], ({ type }) => light(type))).toEqual([]);
    },
  );

  it.each(SIDES)('have room for the whole force near the way in on the %s', (side) => {
    const way = CITY_PLACES.ways.find((one) => one.side === side);
    const shade = shelters.find((tiles) =>
      tiles.some((tile) => distance(tile, WAITING_PLACES[side]) < 3),
    );
    const walks = walksTo([way?.middle as TilePosition]);
    for (const tile of shade ?? []) expect(walkAt(walks, tile)).toBeLessThanOrEqual(FURTHEST);
    expect(leftOutside(shade ?? [], ({ type }) => type !== 'mobileCamp')).toEqual([]);
  });

  it('near the ways in are out of sight and reach of the city', () => {
    const state = createMission({ scenario: SHOCK_TREATMENT, seed: 1 });
    const theirs = [...state.units, ...state.buildings].filter(({ faction }) => faction !== 'blue');
    for (const side of SIDES) {
      const { x, y } = WAITING_PLACES[side];
      const nearest = Math.min(...theirs.map((one) => distance(one, { x: x + 0.5, y: y + 0.5 })));
      expect(nearest).toBeGreaterThan(VALUES.buildings.headOffice.vision + 1);
    }
  });
});
