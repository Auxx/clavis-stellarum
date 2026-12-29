import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { secondsToTicks } from '../clock';
import { armourOf } from '../combat/damage';
import { canPlace } from '../buildings/placement';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { BIG_STRIKE } from '../scenarios/big-strike';
import { DEPOSIT_ROWS } from '../scenarios/fuel-rig';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import {
  BIG_STRIKE_MAP,
  CAMP_MARK,
  DEPOSIT,
  DEPOSIT_MIDDLE,
  DEPOSIT_PARTS,
  EAST_FIELD,
  NESTS,
  SOUTH_FIELD,
  WEST_FIELD,
} from './big-strike-map';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isReached,
} from './map-checks';
import { isInShelter, objectTiles, tileIndex, TileKind, type TilePosition } from './map-data';

const map = loadMap(BIG_STRIKE_MAP, VALUES.economy.substratePerFieldTile);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;
const { construction, buildings, units } = VALUES;

const tileOf = ({ x, y }: TilePosition) => ({ x: Math.floor(x), y: Math.floor(y) });
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));
const shelters = map.objects.map((object) =>
  objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
);
const EDGES = [
  ['east', ({ x }: TilePosition) => x === map.width - 1],
  ['south', ({ y }: TilePosition) => y === map.height - 1],
] as const;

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

describe('the map of The big strike (AC-WAR-007.2)', () => {
  it('has blue in the west, and no camp of an opponent', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(map.redStart).toBeNull();
    expect(map.dark).toBe(false);
    expect(createMission({ scenario: BIG_STRIKE, seed: 1 }).buildings).toEqual([]);
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has the deposit in the middle, in the open, with its usual shape', () => {
    expect(BIG_STRIKE_MAP.rows.slice(DEPOSIT.y, DEPOSIT.y + DEPOSIT.height)).toEqual(
      DEPOSIT_ROWS.map((row) => expect.stringContaining(row) as string),
    );
    const fuel = connectedRegions(map, TileKind.FuelDeposit);
    expect(fuel.map(boundingRect)).toEqual([DEPOSIT]);
    expect(Math.abs(DEPOSIT_MIDDLE.x - map.width / 2)).toBeLessThan(3);
    expect(Math.abs(DEPOSIT_MIDDLE.y - map.height / 2)).toBeLessThan(3);
    // Nobody at it stands in the shade.
    const shade = shelters.flat().map((tile) => distanceToRect(tile, DEPOSIT));
    expect(Math.min(...shade)).toBeGreaterThan(2);
  });

  it('has room for three fuel rigs, and no more, with a camp at its place', () => {
    const state = createMission({ scenario: { ...BIG_STRIKE, units: [] }, seed: 1 });
    state.vision.blue.revealed.fill(true);
    const { x: campX, y: campY } = tileOf(CAMP_MARK);
    placeBuilding(state, 'campCentre', 'blue', campX - 1, campY - 1, { finished: true });
    const places = ground.filter(({ x, y }) => canPlace(state, 'blue', 'fuelRig', x, y).allowed);
    expect(places.length).toBeGreaterThan(3);
    expect(DEPOSIT_PARTS).toHaveLength(VALUES.fuelDeposit.room);
    for (const { x, y } of DEPOSIT_PARTS) {
      const place = [x - 0.5, y - 0.5] as const;
      expect(canPlace(state, 'blue', 'fuelRig', ...place).allowed).toBe(true);
      placeBuilding(state, 'fuelRig', 'blue', ...place, { finished: true });
    }
    expect(places.some(({ x, y }) => canPlace(state, 'blue', 'fuelRig', x, y).allowed)).toBe(false);
  });

  it('has the place of the camp in reach of the deposit, but not beside it', () => {
    const way = findPath(grid, tileOf(CAMP_MARK), tileOf(DEPOSIT_MIDDLE));
    expect(way.at(-1)).toEqual(tileOf(DEPOSIT_MIDDLE));
    const apart = distanceToRect(tileOf(CAMP_MARK), DEPOSIT);
    // No gun turret of the camp covers the fuel rigs.
    expect(apart).toBeGreaterThan(1 + construction.range + VALUES.weapons.gunTurret.range);
    expect(apart).toBeLessThan(30);
  });

  it('has room, ice and the largest field at the place of the camp', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual([WEST_FIELD, EAST_FIELD, SOUTH_FIELD]);
    expect(fields.map(({ length }) => length)).toEqual([48, 30, 30]);
    expect(distanceToRect(tileOf(CAMP_MARK), WEST_FIELD)).toBeLessThanOrEqual(12);

    const state = createMission({ scenario: { ...BIG_STRIKE, units: [] }, seed: 1 });
    const camp = createUnit(state, 'mobileCamp', 'blue', CAMP_MARK.x, CAMP_MARK.y);
    expect(checkDeploy(state, camp.id)?.fits).toBe(true);
    const { x, y } = tileOf(CAMP_MARK);
    const centre = { x: x - 1, y: y - 1, width: 3, height: 3 };
    const ice = connectedRegions(map, TileKind.Ice);
    expect(
      ice.some((tiles) =>
        tiles.every((tile) => distanceToRect(tile, centre) <= construction.range),
      ),
    ).toBe(true);
  });

  it('has more at the camp than the mission takes', () => {
    // The script of the tests spends about 4,600 with one fuel rig and twelve tanks, which is the longest way.
    expect(48 * VALUES.economy.substratePerFieldTile).toBeGreaterThan(2 * 4_600);
  });

  it('has everybody on free tiles', () => {
    const state = createMission({ scenario: BIG_STRIKE, seed: 1 });
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });
});

describe('the ways in (AC-WAR-007.2, AC-WAR-007.5)', () => {
  it.each(EDGES)('is a wide open edge in the %s that no camp sees all of', (_, isEdge) => {
    const open = ground.filter(isEdge);
    expect(open.length).toBeGreaterThan(20);
    const state = createMission({ scenario: { ...BIG_STRIKE, units: [] }, seed: 1 });
    const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
    // A gun turret sees the furthest, from the end of the area.
    const sight = 1 + construction.range + buildings.gunTurret.vision;
    const watching = ground.filter(
      (centre) =>
        open.every(
          ({ x, y }) => Math.abs(x - centre.x) <= sight && Math.abs(y - centre.y) <= sight,
        ) &&
        checkDeploy(state, Object.assign(camp, { x: centre.x + 0.5, y: centre.y + 0.5 }).id)?.fits,
    );
    expect(watching).toEqual([]);
  });

  it('has no other edge that anybody can come in from', () => {
    expect(ground.filter(({ x, y }) => x === 0 || y === 0)).toEqual([]);
  });

  it('leads from both edges to the deposit and to the camp', () => {
    const toDeposit = walksTo([tileOf(DEPOSIT_MIDDLE)]);
    const toCamp = walksTo([tileOf(CAMP_MARK)]);
    for (const [, isEdge] of EDGES) {
      const nearest = (walks: number[]) =>
        Math.min(...ground.filter(isEdge).map(({ x, y }) => walks[tileIndex(map, x, y)] as number));
      expect(nearest(toDeposit)).toBeLessThan(60);
      expect(nearest(toCamp)).toBeLessThan(90);
    }
  });

  it('has its nests on every side of the deposit, out of sight of it and of the camp', () => {
    expect(map.nests).toHaveLength(NESTS.length);
    expect(map.nests).toEqual(expect.arrayContaining([...NESTS]));
    for (const nest of NESTS) {
      expect(isBlocked(grid, nest.x, nest.y)).toBe(false);
      expect(distance(nest, DEPOSIT_MIDDLE)).toBeGreaterThan(units.mainTank.vision + 6);
      expect(distance(nest, CAMP_MARK)).toBeGreaterThan(buildings.campCentre.vision + 6);
    }
  });
});

describe('the shelters of The big strike (AC-MAP-004.5)', () => {
  const walks = walksTo(shelters.flat());

  it('are at most 20 tiles of walking from any place there is', () => {
    const far = ground.filter(({ x, y }) => (walks[tileIndex(map, x, y)] as number) > FURTHEST);
    expect(far).toEqual([]);
  });

  it('can be reached from the deposit within the warning of a flare, without a radar', () => {
    const slowest = Math.min(units.rifleInfantry.speed, units.rocketInfantry.speed);
    const fromDeposit = ground
      .filter((tile) => distanceToRect(tile, DEPOSIT) <= 1)
      .map(({ x, y }) => walks[tileIndex(map, x, y)] as number);
    expect(Math.max(...fromDeposit)).toBeLessThan(slowest * VALUES.flares.warning);
  });

  it.each(shelters.map((_, i) => i))(
    'have room for all units of the start that a flare hurts: number %i',
    (index) => {
      const state = createMission({ scenario: BIG_STRIKE, seed: 1 });
      state.units = state.units.filter(({ faction }) => faction === 'blue');
      const light = state.units.filter(({ type }) => armourOf(type) === 'light');
      expect(light.map(({ type }) => type).sort()).toEqual([
        'repairBot',
        'rifleInfantry',
        'rifleInfantry',
        'rocketInfantry',
      ]);
      light.forEach((unit, i) => {
        const { x, y } = (shelters[index] ?? [])[i] as TilePosition;
        const spot = { x: x + 0.5, y: y + 0.5 };
        Object.assign(unit, { ...spot, hold: spot });
      });
      runTicks(state, secondsToTicks(5));
      expect(light.every((unit) => isInShelter(map, unit))).toBe(true);
      expect(deepestOverlap(light)).toBeLessThan(0.01);
    },
  );
});
