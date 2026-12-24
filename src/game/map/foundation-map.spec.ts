import { describe, expect, it } from 'vitest';
import { announceFlare, flareStatus } from '../economy/flares';
import { checkDeploy } from '../buildings/deploy';
import { createMission } from '../mission';
import { createBlockedGrid } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { FOUNDATION } from '../scenarios/foundation';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, isCalm } from '../units/unit';
import { VALUES } from '../values';
import { FOUNDATION_MAP, LARGE_FIELD, ROAD_START, SMALL_FIELD } from './foundation-map';
import { loadMap } from './load-map';
import {
  boundingRect,
  connectedRegions,
  distance,
  distanceToRect,
  floodFill,
  isReached,
} from './map-checks';
import { isInShelter, objectTiles, tileAt, TileKind, type TilePosition } from './map-data';

const map = loadMap(FOUNDATION_MAP, 200);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;

const reached = floodFill(map, map.blueStart);
const ground: TilePosition[] = [];
for (let y = 0; y < map.height; y++) {
  for (let x = 0; x < map.width; x++) if (isReached(map, reached, { x, y })) ground.push({ x, y });
}

function walk(from: TilePosition, to: TilePosition): number {
  let length = 0;
  let last = from;
  for (const next of findPath(grid, from, to)) {
    length += distance(last, next);
    last = next;
  }
  return last.x === to.x && last.y === to.y ? length : Infinity;
}

const shelters = map.objects.map((object) =>
  objectTiles(object).filter(({ kind }) => kind === TileKind.Shelter),
);

/** Every tile on which a mobile camp could deploy. */
const deployable = (() => {
  const state = createMission({ scenario: { ...FOUNDATION, units: [] }, seed: 1 });
  const camp = createUnit(state, 'mobileCamp', 'blue', 0, 0);
  return ground.filter(({ x, y }) => {
    Object.assign(camp, { x: x + 0.5, y: y + 0.5 });
    return checkDeploy(state, camp.id)?.fits;
  });
})();

describe('the map of mission 3 (AC-TUT-001.1)', () => {
  it('has blue in the west, and no camp of red', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    expect(map.redStart).toBeNull();
  });

  it('has no ground that nobody can get to', () => {
    expect(ground).toHaveLength(map.tiles.filter((kind) => kind !== TileKind.Rock).length);
  });

  it('has a small field near the start and a larger one further away (AC-TUT-004.2)', () => {
    const fields = connectedRegions(map, TileKind.Substrate);
    expect(fields.map(boundingRect)).toEqual([SMALL_FIELD, LARGE_FIELD]);
    expect(fields.map(({ length }) => length)).toEqual([25, 40]);
    expect(distanceToRect(map.blueStart, SMALL_FIELD)).toBeLessThanOrEqual(12);
    expect(distanceToRect(map.blueStart, LARGE_FIELD)).toBeGreaterThan(25);
  });

  it('has a calm slab beside the larger field, which does not reach into it (AC-TUT-004.2)', () => {
    const state = createMission({ scenario: FOUNDATION, seed: 1 });
    const slabs = state.units.filter(isCalm);
    expect(slabs.map(({ type }) => type)).toEqual(['slab']);
    const [slab] = slabs;
    if (!slab) throw new Error('no slab');
    const away = distanceToRect({ x: Math.floor(slab.x), y: Math.floor(slab.y) }, LARGE_FIELD);
    expect(away).toBeGreaterThan(VALUES.slabs.provokeRange);
    expect(away).toBeLessThanOrEqual(5);
  });

  it('has a nest for each field, which is the nearest to it', () => {
    expect(map.nests).toHaveLength(2);
    const nearest = [SMALL_FIELD, LARGE_FIELD].map((field) =>
      [...map.nests].sort((a, b) => distanceToRect(a, field) - distanceToRect(b, field)).at(0),
    );
    expect(new Set(nearest).size).toBe(2);
  });

  it('has the road come in at the east edge', () => {
    expect(Math.floor(ROAD_START.x)).toBe(map.width - 1);
    expect(isReached(map, reached, { x: map.width - 1, y: Math.floor(ROAD_START.y) })).toBe(true);
    for (const { x, y } of map.tracks.flat()) {
      expect(tileAt(map, Math.floor(x), Math.floor(y))).toBe(TileKind.Ground);
    }
  });

  it('has the units of the start on free tiles, clear of each other', () => {
    const state = createMission({ scenario: FOUNDATION, seed: 1 });
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });
});

describe('wherever the mobile camp is deployed (AC-TUT-001.5)', () => {
  const { range } = VALUES.construction;
  const { gunTurret } = VALUES.buildings;

  it('can deploy in many places, and at the start', () => {
    expect(deployable.length).toBeGreaterThan(200);
    expect(deployable).toContainEqual(map.blueStart);
  });

  it('has ice for a water pump in its area', () => {
    const ice: TilePosition[] = connectedRegions(map, TileKind.Ice).map(boundingRect);
    const without = deployable.filter(
      ({ x, y }) =>
        // The pump is 2 tiles wide, and the camp centre reaches 1 tile round its middle.
        !ice.some(
          (pump) =>
            pump.x >= x - 1 - range &&
            pump.x + 1 <= x + 1 + range &&
            pump.y >= y - 1 - range &&
            pump.y + 1 <= y + 1 + range,
        ),
    );
    expect(without).toEqual([]);
  });

  it.each([
    ['west', 0],
    ['east', FOUNDATION_MAP.rows[0]?.length ?? 0],
  ] as const)('leaves a part of the %s edge that no building of it sees', (_, edge) => {
    const x = edge === 0 ? 0 : edge - 1;
    const open = ground.filter((tile) => tile.x === x);
    // A gun turret sees the furthest, from the end of the area.
    const sight = 1 + range + gunTurret.vision;
    const watched = deployable.filter((camp) =>
      open.every(
        (tile) => Math.abs(tile.x - camp.x) <= sight && Math.abs(tile.y - camp.y) <= sight,
      ),
    );
    expect(open.length).toBeGreaterThan(30);
    expect(watched).toEqual([]);
  });
});

describe('the shelters of mission 3 (AC-MAP-004.5)', () => {
  const furthest = ground
    .map((from) => {
      const ways = shelters.flat().map((tile) => ({ from, tile, length: walk(from, tile) }));
      return ways.reduce((best, one) => (one.length < best.length ? one : best));
    })
    .reduce((worst, one) => (one.length > worst.length ? one : worst));

  it('are at most 20 tiles of walking from any place there is', () => {
    expect(furthest.length).toBeLessThanOrEqual(FURTHEST);
  });

  it('can be reached by the slowest infantry within the warning, from the furthest place', () => {
    const state = createMission({ scenario: { ...FOUNDATION, units: [] }, seed: 1 });
    // Without a camp the mission would be lost at once.
    createUnit(state, 'mobileCamp', 'blue', map.blueStart.x + 0.5, map.blueStart.y + 0.5);
    const { from, tile } = furthest;
    const squad = createUnit(state, 'rocketInfantry', 'blue', from.x + 0.5, from.y + 0.5);
    announceFlare(state);
    const order = { type: 'move', faction: 'blue', unitIds: [squad.id] } as const;
    const command = { ...order, x: tile.x + 0.5, y: tile.y + 0.5 };
    runTicks(state, 1, [{ tick: 1, command }]);
    while (flareStatus(state).phase === 'coming') runTicks(state, 1);
    expect(isInShelter(map, squad)).toBe(true);
  });

  it.each(shelters.map((_, i) => i))(
    'have room for all units of the start that a flare hurts: number %i',
    (index) => {
      const state = createMission({ scenario: FOUNDATION, seed: 1 });
      // The mobile camp has heavy armour, and is a camp centre before the flare is announced.
      const light = state.units.filter(
        ({ type, faction }) => faction === 'blue' && type !== 'mobileCamp',
      );
      expect(light).toHaveLength(5);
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
