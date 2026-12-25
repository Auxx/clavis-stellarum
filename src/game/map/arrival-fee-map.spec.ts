import { describe, expect, it } from 'vitest';
import { announceFlare, flareStatus } from '../economy/flares';
import { createMission } from '../mission';
import { createBlockedGrid, isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { ARRIVAL_FEE } from '../scenarios/arrival-fee';
import { runTicks } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, type Point } from '../units/unit';
import { VALUES } from '../values';
import {
  ARRIVAL_FEE_MAP,
  BEACON,
  FIRST_SHELTER,
  PICKUP_POINT,
  ROVER,
  SURVEY_TEAM,
} from './arrival-fee-map';
import { loadMap } from './load-map';
import { distance, floodFill, isReached } from './map-checks';
import {
  isInShelter,
  isPassableTerrain,
  type MapObject,
  objectTiles,
  propTiles,
  tileAt,
  TileKind,
  type TilePosition,
} from './map-data';

const map = loadMap(ARRIVAL_FEE_MAP, 0);
const grid = createBlockedGrid(map);
/** The most tiles of walking to a shelter (AC-MAP-004.5). */
const FURTHEST = 20;

const tileOf = ({ x, y }: Point): TilePosition => ({ x: Math.floor(x), y: Math.floor(y) });

function walk(from: TilePosition, to: TilePosition): number {
  let length = 0;
  let last = from;
  for (const next of findPath(grid, from, to)) {
    length += distance(last, next);
    last = next;
  }
  if (last.x !== to.x || last.y !== to.y) return Infinity;
  return length;
}

/** The tiles of each shade that a unit can be on. The team sits on two of the last one. */
const shelters = map.objects.map((object) =>
  objectTiles(object).filter(
    ({ kind, x, y }) => kind === TileKind.Shelter && !isBlocked(grid, x, y),
  ),
);
/** The shortest walk to any shade, and where it ends. */
function toShelter(from: TilePosition): { length: number; tile: TilePosition } {
  return shelters
    .flat()
    .map((tile) => ({ length: walk(from, tile), tile }))
    .reduce((best, one) => (one.length < best.length ? one : best));
}

/** Where units can get to from the start, if they can't go to the tiles that `closed` accepts. */
const reachable = (closed: (x: number, y: number) => boolean = () => false) =>
  floodFill(map, map.blueStart, (x, y) => isBlocked(grid, x, y) || closed(x, y));

const reached = reachable();
const teamTiles = map.props.filter(({ kind }) => kind === 'surveyTeam').flatMap(propTiles);
const ground: TilePosition[] = [];
for (let y = 0; y < map.height; y++) {
  for (let x = 0; x < map.width; x++) if (isReached(map, reached, { x, y })) ground.push({ x, y });
}

/** Whether a unit on one of the tiles reached can be near enough to a place for what happens there. */
const isNearReached = (tiles: boolean[], place: Point) =>
  ground.some((tile) => {
    if (!isReached(map, tiles, tile)) return false;
    const dx = Math.max(tile.x - place.x, 0, place.x - tile.x - 1);
    const dy = Math.max(tile.y - place.y, 0, place.y - tile.y - 1);
    return Math.hypot(dx, dy) <= VALUES.arrivalFee.reached;
  });

describe('the map of mission 1 (AC-TUT-001.1)', () => {
  it('has blue in the west, and the goals east of it', () => {
    expect(map.blueStart.x).toBeLessThan(map.width / 4);
    for (const place of [BEACON, ROVER, SURVEY_TEAM, PICKUP_POINT]) {
      expect(place.x).toBeGreaterThan(map.blueStart.x + FURTHEST);
    }
    expect(BEACON.x).toBeLessThan(ROVER.x);
    expect(ROVER.x).toBeLessThan(SURVEY_TEAM.x);
  });

  it('has no ground that nobody can get to', () => {
    const free = map.tiles.filter(
      (_, i) => !isBlocked(grid, i % map.width, Math.floor(i / map.width)),
    );
    expect(ground).toHaveLength(free.length);
  });

  it('has two overhangs on the way and a wreck at the end, with the team in its shade', () => {
    expect(map.objects.map(({ kind }) => kind)).toEqual(['overhang', 'overhang', 'wreck']);
    expect(isInShelter(map, SURVEY_TEAM)).toBe(true);
    const shade = objectTiles(map.objects[2] as MapObject);
    for (const tile of teamTiles) {
      expect(shade).toContainEqual({ ...tile, kind: TileKind.Shelter });
    }
  });

  it('has only ways that lead past the first overhang, where the flare is announced', () => {
    const near = (x: number, y: number) => distance({ x: x + 0.5, y: y + 0.5 }, FIRST_SHELTER) <= 8;
    const without = reachable(near);
    for (const place of [BEACON, ROVER, SURVEY_TEAM, PICKUP_POINT]) {
      expect(isNearReached(reached, place)).toBe(true);
      expect(isNearReached(without, place)).toBe(false);
    }
    // The player isn't warned before the first step.
    expect(isReached(map, without, map.blueStart)).toBe(true);
  });

  it('has only ways to the rest of the map that reach the beacon first', () => {
    const { reached: near } = VALUES.arrivalFee;
    // Whoever is on any part of such a tile is near enough.
    const corners = [0, 1].flatMap((dx) => [0, 1].map((dy) => ({ dx, dy })));
    const without = reachable((x, y) =>
      corners.every(({ dx, dy }) => distance({ x: x + dx, y: y + dy }, BEACON) <= near),
    );
    for (const place of [ROVER, SURVEY_TEAM, PICKUP_POINT]) {
      expect(isNearReached(without, place)).toBe(false);
    }
  });

  it('has only ways to the team that pass the rover, in sight of it', () => {
    const sight = Math.min(...ARRIVAL_FEE.units.map(({ type }) => VALUES.units[type].vision));
    const near = (x: number, y: number) => distance({ x: x + 0.5, y: y + 0.5 }, ROVER) <= sight - 1;
    const without = reachable(near);
    expect(isNearReached(without, SURVEY_TEAM)).toBe(false);
  });
});

describe('the shelters of mission 1 (AC-MAP-004.5)', () => {
  const furthest = ground
    .map((from) => ({ from, ...toShelter(from) }))
    .reduce((worst, one) => (one.length > worst.length ? one : worst));

  it('are at most 20 tiles of walking from any place there is', () => {
    expect(furthest.length).toBeLessThanOrEqual(FURTHEST);
  });

  it('can be reached by infantry within the warning, from the furthest place', () => {
    const state = createMission({ scenario: { ...ARRIVAL_FEE, units: [] }, seed: 1 });
    const { from, tile } = furthest;
    const squad = createUnit(state, 'rifleInfantry', 'blue', from.x + 0.5, from.y + 0.5);
    announceFlare(state);
    const order = { type: 'move', faction: 'blue', unitIds: [squad.id] } as const;
    const command = { ...order, x: tile.x + 0.5, y: tile.y + 0.5 };
    runTicks(state, 1, [{ tick: 1, command }]);
    while (flareStatus(state).phase === 'coming') runTicks(state, 1);
    expect(isInShelter(map, squad)).toBe(true);
    runTicks(state, 200);
    expect(squad.health).toBe(VALUES.units.rifleInfantry.health);
  });

  it('have their free tiles in one piece, so that nobody is cut off in one', () => {
    for (const tiles of shelters) {
      const first = tiles[0] as TilePosition;
      const isOther = (x: number, y: number) => !tiles.some((tile) => tile.x === x && tile.y === y);
      const piece = floodFill(map, first, isOther);
      expect(tiles.length).toBeGreaterThanOrEqual(ARRIVAL_FEE.units.length);
      expect(tiles.every((tile) => isReached(map, piece, tile))).toBe(true);
    }
  });

  it.each([0, 1, 2])('have room for all units of the mission: number %i', (index) => {
    const state = createMission({ scenario: ARRIVAL_FEE, seed: 1 });
    // One in each corner of the shade, which is as wide as it is for a squad beside another.
    const tiles = shelters[index] ?? [];
    const places = [tiles[0], tiles[1], tiles.at(-1)] as TilePosition[];
    state.units.forEach((unit, i) => {
      const { x, y } = places[i] as TilePosition;
      const spot = { x: x + 0.5, y: y + 0.5 };
      Object.assign(unit, { ...spot, hold: spot });
    });
    // They push each other aside if they are too close.
    runTicks(state, 200);
    expect(state.units.map((unit) => isInShelter(map, unit))).toEqual([true, true, true]);
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    expect(deepestOverlap(state.units)).toBeLessThan(0.01);
  });
});

describe('what lies about in mission 1 (REQ-TUT-002)', () => {
  it('is the beacon, the rover, the team and the pickup point, where the goals are', () => {
    expect(map.props).toMatchObject([
      { kind: 'beacon', ...BEACON },
      { kind: 'rover', ...ROVER },
      { kind: 'surveyTeam', ...SURVEY_TEAM },
      { kind: 'pickupPoint', ...PICKUP_POINT },
    ]);
  });

  it('blocks one tile of the beacon, two of the rover and two of the team (AC-TUT-002.6)', () => {
    const blocked: TilePosition[] = [];
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        if (isBlocked(grid, x, y) && isPassableTerrain(map, x, y)) blocked.push({ x, y });
      }
    }
    expect(blocked).toEqual([
      { x: 37, y: 9 },
      { x: 64, y: 9 },
      { x: 65, y: 9 },
      { x: 74, y: 21 },
      { x: 75, y: 21 },
    ]);
  });

  it('lies in the middle of the tiles it blocks, so that nothing sticks out of them', () => {
    for (const prop of map.props) {
      const tiles = propTiles(prop);
      if (tiles.length === 0) continue;
      const middle = tiles.reduce((sum, { x }) => sum + x + 0.5, 0) / tiles.length;
      expect(Math.abs(prop.x - middle), prop.kind).toBeLessThanOrEqual(0.11);
    }
  });

  it('has tyre marks from the beacon to the rover, over free ground (AC-TUT-002.2)', () => {
    expect(map.tracks).toHaveLength(1);
    const [track = []] = map.tracks;
    expect(distance(track[0] as Point, BEACON)).toBeLessThanOrEqual(2);
    expect(distance(track.at(-1) as Point, ROVER)).toBeLessThanOrEqual(1.2);
    track.slice(1).forEach((to, i) => {
      const from = track[i] as Point;
      for (let t = 0; t <= 1; t += 0.05) {
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        const tile = tileOf({ x, y });
        expect(tileAt(map, tile.x, tile.y)).toBe(TileKind.Ground);
        expect(isBlocked(grid, tile.x, tile.y)).toBe(false);
      }
    });
  });
});
