import { describe, expect, it } from 'vitest';
import { checkDeploy } from '../buildings/deploy';
import { secondsToTicks } from '../clock';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { HOT_EDGE, HOT_EDGE_HARDER } from '../scenarios/hot-edge';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import {
  EAST_FIELD,
  EAST_SITE,
  HOT_EDGE_MAP,
  NORTH_SHELTER,
  EAST_SHELTER,
  OUTPOST,
  WAY_SHELTERS,
  WEST_CAMP,
  WEST_FIELDS,
} from './hot-edge-map';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isReached,
} from './map-checks';
import {
  isInShelter,
  objectTiles,
  tileAt,
  tileIndex,
  TileKind,
  type TilePosition,
} from './map-data';

const map = loadMap(HOT_EDGE_MAP, 200);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;
const { hotEdge, units, flares, construction, buildings, weapons } = VALUES;

const tileOf = ({ x, y }: TilePosition) => ({ x: Math.floor(x), y: Math.floor(y) });
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));

const shelters = map.objects.map((object) =>
  objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
);

/** How far every tile is from the nearest of some tiles, walking straight and diagonally. */
function walksTo(
  tiles: readonly TilePosition[],
  closed: (tile: TilePosition) => boolean = () => false,
): number[] {
  const walks = map.tiles.map(() => Infinity);
  for (const { x, y } of tiles) walks[tileIndex(map, x, y)] = 0;
  const queue = new Set(tiles.map(({ x, y }) => tileIndex(map, x, y)));
  const blocked = (x: number, y: number) => isBlocked(grid, x, y) || closed({ x, y });
  // Every tile that gets nearer is looked at again, also while looping.
  for (const from of queue) {
    queue.delete(from);
    const x = from % map.width;
    const y = Math.floor(from / map.width);
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        // No cutting of corners.
        if (blocked(x + dx, y + dy) || blocked(x + dx, y) || blocked(x, y + dy)) continue;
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

/** Every tile on which a mobile camp could deploy. */
const deployable = (() => {
  const state = createMission({ scenario: { ...HOT_EDGE, units: [] }, seed: 1 });
  const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
  return ground.filter(({ x, y }) => {
    Object.assign(camp, { x: x + 0.5, y: y + 0.5 });
    return checkDeploy(state, camp.id)?.fits;
  });
})();

describe('the map of The hot edge (AC-TUT-001.1)', () => {
  it('has blue in the west, the outpost in the middle and the site in the east', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(OUTPOST.x).toBeGreaterThan(map.width / 3);
    expect(OUTPOST.x).toBeLessThan((map.width * 2) / 3);
    expect(EAST_SITE.x).toBeGreaterThan((map.width * 3) / 4);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has two fields near the start and a larger one at the east site (AC-ENC-002.6)', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual([...WEST_FIELDS, EAST_FIELD]);
    expect(fields.map(({ length }) => length)).toEqual([25, 25, 40]);
    for (const field of WEST_FIELDS) {
      expect(distanceToRect(map.blueStart, field)).toBeLessThanOrEqual(15);
    }
    expect(distanceToRect(tileOf(EAST_SITE), EAST_FIELD)).toBeLessThanOrEqual(8);
  });

  it('has room for a camp and ice for a pump at both camps (AC-ENC-002.6)', () => {
    for (const place of [WEST_CAMP, EAST_SITE]) {
      const middle = tileOf(place);
      expect(deployable).toContainEqual(middle);
      const area = { x: middle.x - 1 - construction.range, y: middle.y - 1 - construction.range };
      const inArea = ({ x, y }: TilePosition, size: number) =>
        x >= area.x &&
        y >= area.y &&
        x + size <= area.x + 3 + 2 * construction.range &&
        y + size <= area.y + 3 + 2 * construction.range;
      const ice = connectedRegions(map, TileKind.Ice).map(boundingRect);
      expect(ice.some((pump) => inArea(pump, pump.width))).toBe(true);
      // More than all the buildings of a mission need.
      const free = ground.filter(
        (tile) => inArea(tile, 1) && tileAt(map, tile.x, tile.y) === TileKind.Ground,
      );
      expect(free.length).toBeGreaterThan(200);
    }
  });

  it('has the road on open ground', () => {
    for (const { x, y } of map.tracks.flat()) {
      expect(tileAt(map, Math.floor(x), Math.floor(y))).toBe(TileKind.Ground);
    }
  });

  it.each([HOT_EDGE, HOT_EDGE_HARDER])('has the units of $name on free tiles', (scenario) => {
    const state = createMission({ scenario, seed: 1 });
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });
});

describe('the edges of the map (AC-TUT-001.6)', () => {
  it.each([
    ['west', ({ x }: TilePosition) => x === 0, WEST_CAMP],
    ['south, below the first camp', ({ x, y }: TilePosition) => y === 47 && x < 56, WEST_CAMP],
    ['south, below the second camp', ({ x, y }: TilePosition) => y === 47 && x > 56, EAST_SITE],
  ])('leave a part of the %s that no camp sees', (_, isEdge, camp) => {
    const open = ground.filter(isEdge);
    expect(open.length).toBeGreaterThan(30);
    // A gun turret sees the furthest, from the end of the area.
    const sight = 1 + construction.range + buildings.gunTurret.vision;
    const watched = deployable.filter((centre) =>
      open.every(({ x, y }) => Math.abs(x - centre.x) <= sight && Math.abs(y - centre.y) <= sight),
    );
    expect(watched).toEqual([]);
    // Whoever comes in there is nearer to this camp than to the other.
    const other = camp === WEST_CAMP ? EAST_SITE : WEST_CAMP;
    const [near, far] = [walksTo([tileOf(camp)]), walksTo([tileOf(other)])];
    expect(open.every((tile) => walkAt(near, tile) < walkAt(far, tile))).toBe(true);
  });

  it('are not joined in the south, so that nobody goes east that way', () => {
    const middle = (place: TilePosition) => place.x >= 45 && place.x <= 70;
    expect(ground.filter((tile) => middle(tile) && tile.y > 33)).toEqual([]);
  });
});

describe('the ways to the east site (AC-ENC-002.3, AC-ENC-002.5)', () => {
  const { alertRange } = hotEdge.outpost;
  /** Out of the reach of everything that the outpost has, wherever its guards stand. */
  const state = createMission({ scenario: HOT_EDGE, seed: 1 });
  const reds = [
    ...state.units.filter(({ faction }) => faction === 'red'),
    ...state.buildings.map(({ x, y }) => ({ x: x + 1, y: y + 1 })),
  ];
  const range = Math.max(...Object.values(weapons).map((weapon) => weapon.range));
  const nearOutpost = (tile: TilePosition) =>
    distance(tile, OUTPOST) <= alertRange + 2 ||
    reds.some((red) => distance({ x: tile.x + 0.5, y: tile.y + 0.5 }, red) <= range + 2);

  it('are a direct one past the outpost, and a longer one that keeps away from it', () => {
    const direct = findPath(grid, map.blueStart, tileOf(EAST_SITE));
    expect(direct.at(-1)).toEqual(tileOf(EAST_SITE));
    const short = walkAt(walksTo([tileOf(EAST_SITE)]), map.blueStart);
    const around = walkAt(walksTo([tileOf(EAST_SITE)], nearOutpost), map.blueStart);
    expect(around).toBeLessThan(Infinity);
    expect(around).toBeGreaterThan(short + 5);
  });

  it('have at least four shelters on the way round, each within reach of the next', () => {
    const slowest = Math.min(units.rifleInfantry.speed, units.rocketInfantry.speed);
    const ways = [...WAY_SHELTERS];
    expect(ways.length).toBeGreaterThanOrEqual(4);
    ways.slice(1).forEach((index, i) => {
      const before = shelters[ways[i] as number] ?? [];
      const walks = walksTo(shelters[index] ?? [], nearOutpost);
      const furthest = Math.max(...before.map((tile) => walkAt(walks, tile)));
      expect(furthest).toBeLessThan(slowest * flares.warning);
    });
    // The first is at the camp and the last at the site.
    const [first, last] = [ways[0], ways.at(-1)].map((i) => walksTo(shelters[i as number] ?? []));
    expect(walkAt(first ?? [], WEST_CAMP)).toBeLessThan(FURTHEST);
    expect(walkAt(last ?? [], EAST_SITE)).toBeLessThan(FURTHEST);
  });

  it('let infantry walk from each shelter to the next within the warning', () => {
    const ways = [...WAY_SHELTERS];
    for (const [i, index] of ways.slice(1).entries()) {
      const one = createMission({ scenario: { ...HOT_EDGE, units: [], guardGroups: [] }, seed: 1 });
      one.buildings = [];
      createUnit(one, 'mobileCamp', 'blue', WEST_CAMP.x, WEST_CAMP.y);
      const from = shelters[ways[i] as number]?.[0] as TilePosition;
      const to = shelters[index]?.at(-2) as TilePosition;
      const squad = createUnit(one, 'rocketInfantry', 'blue', from.x + 0.5, from.y + 0.5);
      const order = { type: 'move', faction: 'blue', unitIds: [squad.id] } as const;
      const command = { ...order, x: to.x + 0.5, y: to.y + 0.5 };
      runTicks(one, secondsToTicks(flares.warning), [{ tick: 1, command }]);
      expect(isInShelter(map, squad), `${ways[i] ?? ''} to ${index}`).toBe(true);
    }
  });

  it('have the two that El Mandato hold on it (AC-ENC-002.8)', () => {
    const held = [NORTH_SHELTER, EAST_SHELTER].map((place) =>
      shelters.findIndex((tiles) => tiles.some(({ x, y }) => x === place.x && y === place.y)),
    );
    expect(new Set(held).size).toBe(2);
    for (const index of held) expect(WAY_SHELTERS).toContain(index);
  });
});

describe('the shelters of The hot edge (AC-MAP-004.5)', () => {
  const walks = walksTo(shelters.flat());

  it('are at most 20 tiles of walking from any place there is', () => {
    expect(ground.filter((tile) => walkAt(walks, tile) > FURTHEST)).toEqual([]);
  });

  it.each(shelters.map((_, i) => i))(
    'have room for all units of the start that a flare hurts: number %i',
    (index) => {
      const state = createMission({ scenario: HOT_EDGE, seed: 1 });
      state.units = state.units.filter(({ faction }) => faction === 'blue');
      const light = state.units.filter(({ type }) => type !== 'mobileCamp');
      expect(light).toHaveLength(4);
      state.guardGroups = [];
      state.buildings = [];
      light.forEach((unit, i) => {
        const { x, y } = (shelters[index] ?? [])[i] as TilePosition;
        const spot = { x: x + 0.5, y: y + 0.5 };
        Object.assign(unit, { ...spot, hold: spot });
      });
      // They push each other aside if they are too close.
      runTicks(state, 200);
      expect(light.every((unit) => isInShelter(map, unit))).toBe(true);
      expect(deepestOverlap(light)).toBeLessThan(0.01);
    },
  );
});
