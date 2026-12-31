import { describe, expect, it } from 'vitest';
import { middleOf } from '../buildings/building';
import { checkDeploy } from '../buildings/deploy';
import { createMission } from '../mission';
import { createBlockedGrid } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { ASSET_RECOVERY, ASSET_RECOVERY_HARDER } from '../scenarios/asset-recovery';
import { DARK_EDGE, DARK_EDGE_HARDER } from '../scenarios/dark-edge';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from '../scenarios/hostile-takeover';
import { SCENARIOS } from '../scenarios/scenario';
import { SHORT_SUPPLY } from '../scenarios/short-supply';
import { THROUGH_THE_GARDENS } from '../scenarios/through-the-gardens';
import { reachesIce } from '../story/dark-edge';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import {
  CAMP_MARKS,
  DARK_EDGE_MAP,
  HELD_ICE,
  ICE,
  NORTH_FIELD,
  NORTH_NEST,
  OUTPOST,
  ROUND_ICE,
  SOUTH_FIELD,
  SOUTH_NEST,
  WEST_FIELD,
} from './dark-edge-map';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isReached,
} from './map-checks';
import { tileAt, TileKind, type TilePosition } from './map-data';

const map = loadMap(DARK_EDGE_MAP, 200);
const grid = createBlockedGrid(map);
const { construction, darkEdge } = VALUES;

const tileOf = ({ x, y }: TilePosition) => ({ x: Math.floor(x), y: Math.floor(y) });
const all = map.tiles.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
const reached = floodFill(map, map.blueStart);
const ground = all.filter((tile) => isReached(map, reached, tile));

/** Every tile on which a mobile camp could deploy, of a map without anybody on it. */
const deployable = (() => {
  const scenario = { ...DARK_EDGE, units: [], buildings: [], guardGroups: [] };
  const state = createMission({ scenario, seed: 1 });
  const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
  return ground.filter(({ x, y }) => {
    Object.assign(camp, { x: x + 0.5, y: y + 0.5 });
    return checkDeploy(state, camp.id)?.fits;
  });
})();

/** The places for a water pump in the area of a camp centre, by their top-left tiles. */
function pumpPlaces({ x, y }: TilePosition): TilePosition[] {
  const reach = 1 + construction.range;
  const isIce = (left: number, top: number) => tileAt(map, left, top) === TileKind.Ice;
  return ground.filter(
    (one) =>
      one.x >= x - reach &&
      one.x + 1 <= x + reach &&
      one.y >= y - reach &&
      one.y + 1 <= y + reach &&
      isIce(one.x, one.y) &&
      isIce(one.x + 1, one.y) &&
      isIce(one.x, one.y + 1) &&
      isIce(one.x + 1, one.y + 1),
  );
}
const atIce = deployable.filter((centre) => pumpPlaces(centre).length > 0);
const toMark = ({ x, y }: TilePosition) =>
  Math.min(...CAMP_MARKS.map((mark) => distance(mark, { x: x + 0.5, y: y + 0.5 })));

describe('the map of The dark edge (AC-TUT-001.1, AC-ENC-003.2)', () => {
  it('has blue in the west, the ice in the middle and the outpost in the east', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(ICE.x).toBeGreaterThan(map.width / 3);
    expect(ICE.x).toBeLessThan((map.width * 2) / 3);
    expect(OUTPOST.x).toBeGreaterThan((map.width * 3) / 4);
    expect(map.redStart).toBeNull();
  });

  it('is dark, like those that Shinsei have a camp on, and no other', () => {
    expect(map.dark).toBe(true);
    const dark = Object.values(SCENARIOS).filter((one) => loadMap(one.map, 200).dark);
    expect(dark).toEqual([
      DARK_EDGE,
      DARK_EDGE_HARDER,
      HOSTILE_TAKEOVER,
      HOSTILE_TAKEOVER_HARDER,
      ASSET_RECOVERY,
      ASSET_RECOVERY_HARDER,
      SHORT_SUPPLY,
      THROUGH_THE_GARDENS,
    ]);
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has a field near each mark, and the largest at the one nearest to the start', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual([NORTH_FIELD, WEST_FIELD, SOUTH_FIELD]);
    [WEST_FIELD, NORTH_FIELD, SOUTH_FIELD].forEach((field, i) => {
      expect(distanceToRect(tileOf(CAMP_MARKS[i] as TilePosition), field)).toBeLessThanOrEqual(8);
    });
    expect(fields.map(({ length }) => length)).toEqual([20, 35, 24]);
  });

  it('has all its ice in one deposit', () => {
    const [deposit, ...others] = connectedRegions(map, TileKind.Ice);
    expect(others).toEqual([]);
    expect(deposit?.length).toBeGreaterThan(150);
    expect(deposit).toContainEqual(tileOf(ICE));
  });

  it('has its nests where the script sends packs from', () => {
    expect(map.nests).toEqual([NORTH_NEST, SOUTH_NEST]);
  });

  it('has the road on open ground', () => {
    for (const place of map.tracks.flat()) {
      expect(tileAt(map, Math.floor(place.x), Math.floor(place.y))).toBe(TileKind.Ground);
    }
  });

  it.each([DARK_EDGE, DARK_EDGE_HARDER])('has everybody of $name on free tiles', (scenario) => {
    const state = createMission({ scenario, seed: 1 });
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
    for (const { type, x, y } of state.buildings) {
      const { width, height } = VALUES.buildings[type].size;
      const wanted = type === 'waterPump' ? TileKind.Ice : TileKind.Ground;
      for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) expect(tileAt(map, x + dx, y + dy)).toBe(wanted);
      }
    }
  });
});

describe('where a camp reaches the ice (AC-ENC-003.4)', () => {
  it('is only round the places that the first goal marks', () => {
    expect(atIce.length).toBeGreaterThan(0);
    expect(atIce.filter((centre) => toMark(centre) > 7)).toEqual([]);
    // Most of the map is out of reach.
    expect(atIce.length).toBeLessThan(deployable.length / 4);
  });

  it('is at every mark, also for a camp that is a little beside it', () => {
    for (const mark of CAMP_MARKS) {
      const { x, y } = tileOf(mark);
      for (const dx of [-1, 0, 1]) {
        for (const dy of [-1, 0, 1]) expect(atIce).toContainEqual({ x: x + dx, y: y + dy });
      }
    }
  });

  it('is where the script says it is', () => {
    const says = deployable.filter(({ x, y }) =>
      reachesIce(map, { type: 'campCentre', x: x - 1, y: y - 1 }),
    );
    expect(says).toEqual(atIce);
  });

  it('has room for three pumps, wherever the first two stand', () => {
    const overlap = (a: TilePosition, b: TilePosition) =>
      Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
    for (const centre of atIce) {
      const places = pumpPlaces(centre);
      // Two pumps take at most this many places from the third, so only a few need a closer look.
      if (places.length > 18) continue;
      for (const first of places) {
        for (const second of places) {
          const isLeft = places.some((one) => !overlap(one, first) && !overlap(one, second));
          expect(isLeft, `${centre.x}, ${centre.y}`).toBe(true);
        }
      }
    }
  });

  it('has room for a camp beside the ice', () => {
    for (const mark of CAMP_MARKS) {
      const { x, y } = tileOf(mark);
      const reach = 1 + construction.range;
      const free = ground.filter(
        (tile) =>
          Math.abs(tile.x - x) <= reach &&
          Math.abs(tile.y - y) <= reach &&
          tileAt(map, tile.x, tile.y) === TileKind.Ground,
      );
      expect(free.length).toBeGreaterThan(100);
    }
  });

  it('is out of reach of the guards on the ice in the harder version (AC-ENC-003.7)', () => {
    const { chaseLimit } = darkEdge.heldIce;
    for (const mark of CAMP_MARKS) expect(distance(mark, HELD_ICE)).toBeGreaterThan(chaseLimit);
  });
});

describe('the way round the ice (AC-ENC-003.8)', () => {
  it('leads over open ground, out of range of the turrets on the ice', () => {
    const state = createMission({ scenario: DARK_EDGE_HARDER, seed: 1 });
    const turrets = state.buildings.filter(({ type }) => type === 'gunTurret');
    for (const place of ROUND_ICE) {
      expect(isReached(map, reached, tileOf(place))).toBe(true);
      for (const turret of turrets) {
        expect(distance(place, middleOf(turret))).toBeGreaterThan(
          VALUES.weapons.gunTurret.range + VALUES.packs.reached,
        );
      }
    }
  });
});

describe('the outpost of The dark edge', () => {
  it('stands across the way to the east edge', () => {
    const edge = ground.filter(({ x }) => x === map.width - 1);
    expect(edge.length).toBeGreaterThan(3);
    const { alertRange } = darkEdge.outpost;
    const path = findPath(grid, map.blueStart, edge[0] as TilePosition);
    expect(path.at(-1)).toEqual(edge[0]);
    // Whoever keeps out of the sight of its guards can't get there.
    const closed = {
      ...map,
      tiles: map.tiles.map((kind, i) => {
        const tile = { x: (i % map.width) + 0.5, y: Math.floor(i / map.width) + 0.5 };
        return distance(tile, OUTPOST) <= alertRange ? TileKind.Rock : kind;
      }),
    };
    const past = floodFill(closed, map.blueStart);
    expect(edge.some((tile) => isReached(closed, past, tile))).toBe(false);
  });

  it.each([DARK_EDGE, DARK_EDGE_HARDER])('has guards for every building in $name', (scenario) => {
    const state = createMission({ scenario, seed: 1 });
    for (const building of state.buildings) {
      const near = state.guardGroups.filter(
        (group) => distance(middleOf(building), group) <= group.chaseLimit,
      );
      expect(near, `${building.type} at ${building.x}, ${building.y}`).not.toHaveLength(0);
    }
  });
});
