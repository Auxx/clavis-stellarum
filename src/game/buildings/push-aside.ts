import { inBounds, tileIndex } from '../map/map-data';
import type { TileRect } from '../map/map-checks';
import type { MissionState } from '../mission';
import { type BlockedGrid, isBlocked } from '../path/blocked-grid';
import { isClearWalk } from '../path/clear-walk';
import { clearanceOf, keepOffRock } from '../units/rock-clearance';
import { isUnderway, type Point, startTravel, type Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';

/** Rounding must not make places that just touch count as overlapping. */
const TOLERANCE = 1e-6;

/** The tiles of the map in connected regions (up, down, left, right). */
interface Regions {
  /** The region of each tile, indexed by `tileIndex`, or -1 for a blocked tile. */
  labels: Int32Array;
  /** How many tiles each region has. */
  sizes: number[];
}

/**
 * The tiles of some rectangles, as indexes into the grid, so that asking about a tile takes
 * the same time however many rectangles there are. Parts off the map are left out.
 */
function coverageOf(grid: BlockedGrid, rects: readonly TileRect[]): ReadonlySet<number> {
  const covered = new Set<number>();
  for (const { x, y, width, height } of rects) {
    for (let tileY = Math.max(y, 0); tileY < Math.min(y + height, grid.height); tileY++) {
      for (let tileX = Math.max(x, 0); tileX < Math.min(x + width, grid.width); tileX++) {
        covered.add(tileIndex(grid, tileX, tileY));
      }
    }
  }
  return covered;
}

/**
 * Moves units off the tiles of buildings that have just been placed, to the nearest free
 * places (AC-BLD-002.8). Call it once for all of them, after the tiles are blocked, so that
 * a line of walls is treated as a whole (AC-BLD-006.5).
 *
 * A unit that the buildings leave in a part of the map they cut off goes too, to the
 * larger part, so the buildings never trap a unit. Units that move get places that
 * overlap no one and are clear of rock and buildings, a place to hold, and a new
 * search for the way to where they were going. Anyone's path through the buildings is
 * dropped too, and so is a place to hold inside them.
 */
export function pushAside(state: MissionState, rects: readonly TileRect[]): void {
  const grid = state.blocked;
  const covered = coverageOf(grid, rects);
  const isInRects = (x: number, y: number) =>
    inBounds(grid, x, y) && covered.has(tileIndex(grid, x, y));
  // Without the buildings, which is how the map was a moment ago.
  const before = labelRegions(grid, (x, y) => isBlocked(grid, x, y) && !isInRects(x, y));
  const after = labelRegions(grid, (x, y) => isBlocked(grid, x, y));
  const stays = largestPieces(before, after);

  const moving = new Set<Unit>();
  const taken: Place[] = [];
  for (const unit of state.units) {
    // A deployed mech never moves (AC-UNT-011.5).
    if (unit.deployed) taken.push(placeOf(unit.hold.x, unit.hold.y, unit));
    else if (needsToMove(grid, rects, before, after, stays, unit)) moving.add(unit);
    else taken.push(placeOf(unit.x, unit.y, unit));
  }
  for (const unit of moving) {
    const tile = tileOf(grid, unit.x, unit.y);
    const region = tile === undefined ? undefined : stays.get(before.labels[tile] as number);
    const spot = findSpot(state, after, region, unit, taken) ?? { x: unit.x, y: unit.y };
    taken.push(placeOf(spot.x, spot.y, unit));
    moveTo(unit, spot);
  }

  for (const unit of state.units) {
    if (moving.has(unit) || unit.deployed) continue;
    if (isInRects(Math.floor(unit.hold.x), Math.floor(unit.hold.y))) {
      unit.hold = { x: unit.x, y: unit.y };
      // The place it was going back to is gone, and it stays where it is.
      if (unit.travel?.returning) unit.travel = null;
    }
    const { travel } = unit;
    if (travel?.path && !pathIsClear(grid, unit, travel.path, travel.next)) {
      // The movement system searches again, with the building in place.
      travel.path = null;
      travel.pathVersion = -1;
      travel.next = 0;
    }
  }
}

/** A place that is taken by a unit. */
interface Place extends Point {
  radius: number;
}

function placeOf(x: number, y: number, unit: Pick<Unit, 'type'>): Place {
  return { x, y, radius: UNIT_RADIUS[unit.type] };
}

/** The index of the tile a position is on, or undefined off the map. */
function tileOf(grid: BlockedGrid, x: number, y: number): number | undefined {
  const tileX = Math.floor(x);
  const tileY = Math.floor(y);
  return inBounds(grid, tileX, tileY) ? tileIndex(grid, tileX, tileY) : undefined;
}

function needsToMove(
  grid: BlockedGrid,
  rects: readonly TileRect[],
  before: Regions,
  after: Regions,
  stays: ReadonlyMap<number, number>,
  unit: Unit,
): boolean {
  // The body reaches out of its tile, and keeps clear of buildings as it does of rock.
  const clearance = clearanceOf(unit);
  const touches = rects.some(
    (rect) =>
      unit.x > rect.x - clearance &&
      unit.x < rect.x + rect.width + clearance &&
      unit.y > rect.y - clearance &&
      unit.y < rect.y + rect.height + clearance,
  );
  if (touches) return true;
  const tile = tileOf(grid, unit.x, unit.y);
  if (tile === undefined) return false;
  const was = before.labels[tile] as number;
  const now = after.labels[tile] as number;
  return was >= 0 && now >= 0 && now !== stays.get(was);
}

/** Puts the unit at a place, and where it holds, as if it had always been there. */
function moveTo(unit: Unit, spot: Point): void {
  unit.x = unit.prevX = spot.x;
  unit.y = unit.prevY = spot.y;
  unit.hold = { x: spot.x, y: spot.y };
  const { travel } = unit;
  if (!travel) return;
  // Going back to its place is over. Going somewhere else starts again from here.
  if (travel.returning) unit.travel = null;
  else if (isUnderway(unit)) startTravel(unit, travel.x, travel.y);
}

/** Whether a unit can walk the rest of its path where it is now. */
function pathIsClear(grid: BlockedGrid, unit: Unit, path: readonly Point[], next: number): boolean {
  let from: Point = unit;
  for (let i = next; i < path.length; i++) {
    const point = path[i] as Point;
    if (!isClearWalk(grid, from, point)) return false;
    from = point;
  }
  return true;
}

/**
 * The nearest place on a free tile of a region, or of any region if there is none given,
 * where the unit overlaps no one that is taken. If everything near is crowded, the nearest
 * place at all, because the separation of units resolves that later.
 */
function findSpot(
  state: MissionState,
  after: Regions,
  region: number | undefined,
  unit: Unit,
  taken: readonly Place[],
): Point | undefined {
  const grid = state.blocked;
  const radius = UNIT_RADIUS[unit.type];
  const clearance = clearanceOf(unit);
  const originX = Math.floor(unit.x);
  const originY = Math.floor(unit.y);
  let best: { spot: Point; away: number } | undefined;
  let crowded: { spot: Point; away: number } | undefined;
  const reach = Math.max(grid.width, grid.height);
  for (let ring = 0; ring <= reach; ring++) {
    // Every tile of a ring is at least this far, less the half tile that the unit stands off.
    if (best && ring - 1 > best.away) break;
    for (let dy = -ring; dy <= ring; dy++) {
      const isEdgeRow = Math.abs(dy) === ring;
      for (let dx = -ring; dx <= ring; dx += isEdgeRow ? 1 : 2 * ring || 1) {
        const x = originX + dx;
        const y = originY + dy;
        if (!inBounds(grid, x, y) || isBlocked(grid, x, y)) continue;
        const label = after.labels[tileIndex(grid, x, y)] as number;
        if (region !== undefined && label !== region) continue;
        const spot = { x: x + 0.5, y: y + 0.5 };
        keepOffRock(grid, spot, clearance);
        const away = Math.hypot(spot.x - unit.x, spot.y - unit.y);
        if (!crowded || away < crowded.away) crowded = { spot, away };
        if (best && away >= best.away) continue;
        const isFree = taken.every(
          (place) =>
            Math.hypot(place.x - spot.x, place.y - spot.y) >= place.radius + radius - TOLERANCE,
        );
        if (isFree) best = { spot, away };
      }
    }
  }
  return (best ?? crowded)?.spot;
}

/** Labels the connected regions of free tiles. */
function labelRegions(grid: BlockedGrid, isClosed: (x: number, y: number) => boolean): Regions {
  const labels = new Int32Array(grid.width * grid.height).fill(-2);
  const sizes: number[] = [];
  const queue: number[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const start = tileIndex(grid, x, y);
      if (labels[start] !== -2) continue;
      if (isClosed(x, y)) {
        labels[start] = -1;
        continue;
      }
      const label = sizes.length;
      labels[start] = label;
      queue.length = 0;
      queue.push(start);
      let size = 0;
      // A for-of over an array also visits the items pushed while looping.
      for (const index of queue) {
        size++;
        const tileX = index % grid.width;
        const tileY = (index - tileX) / grid.width;
        for (const [stepX, stepY] of STEPS) {
          const nextX = tileX + stepX;
          const nextY = tileY + stepY;
          if (!inBounds(grid, nextX, nextY)) continue;
          const next = tileIndex(grid, nextX, nextY);
          if (labels[next] !== -2) continue;
          if (isClosed(nextX, nextY)) {
            labels[next] = -1;
            continue;
          }
          labels[next] = label;
          queue.push(next);
        }
      }
      sizes.push(size);
    }
  }
  return { labels, sizes };
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * For each region of before, the region after it that has most of its tiles, the one
 * a unit is kept in. The first of equal ones wins.
 */
function largestPieces(before: Regions, after: Regions): Map<number, number> {
  const counts = new Map<number, Map<number, number>>();
  before.labels.forEach((was, index) => {
    const now = after.labels[index] as number;
    if (was < 0 || now < 0) return;
    let pieces = counts.get(was);
    if (!pieces) counts.set(was, (pieces = new Map()));
    pieces.set(now, (pieces.get(now) ?? 0) + 1);
  });
  const stays = new Map<number, number>();
  for (const [was, pieces] of counts) {
    let best = -1;
    let bestCount = 0;
    for (const [now, count] of pieces) {
      if (count > bestCount) {
        best = now;
        bestCount = count;
      }
    }
    stays.set(was, best);
  }
  return stays;
}

/** The most answers of `cutsOffTooMuch` that are kept. A preview asks about a few places in every frame. */
const MAX_CUTS = 64;
/** The answers of `cutsOffTooMuch` for each grid, by the places, until its blocked tiles change. */
const cuts = new WeakMap<BlockedGrid, { version: number; byPlaces: Map<string, boolean> }>();

/**
 * Whether buildings on some rectangles of free tiles would, all together, close the last way
 * between two parts of the map, so that some part they cut off has more than `maxPocket`
 * tiles (AC-BLD-002.10, AC-BLD-006.5, D-18.7). Of the pieces a part falls into, the largest
 * one is the one that stays, as in `pushAside`; every other piece is cut off.
 *
 * The map is searched once however many rectangles there are, and again only when they or
 * the blocked tiles have changed since the same grid was asked about them.
 */
export function cutsOffTooMuch(
  grid: BlockedGrid,
  rects: readonly TileRect[],
  maxPocket: number,
): boolean {
  const places = rects.map(({ x, y, width, height }) => `${x},${y},${width},${height}`).join(';');
  const key = `${places}:${maxPocket}`;
  let known = cuts.get(grid);
  if (known?.version !== grid.version || known.byPlaces.size >= MAX_CUTS) {
    known = { version: grid.version, byPlaces: new Map() };
    cuts.set(grid, known);
  }
  const last = known.byPlaces.get(key);
  if (last !== undefined) return last;
  const covered = coverageOf(grid, rects);
  const isInRects = (x: number, y: number) => covered.has(tileIndex(grid, x, y));
  const before = labelRegions(grid, (x, y) => isBlocked(grid, x, y) && !isInRects(x, y));
  const after = labelRegions(grid, (x, y) => isBlocked(grid, x, y) || isInRects(x, y));
  const stays = largestPieces(before, after);
  const cutOff = new Map<number, number>();
  before.labels.forEach((was, index) => {
    const now = after.labels[index] as number;
    if (was < 0 || now < 0 || now === stays.get(was)) return;
    cutOff.set(now, (cutOff.get(now) ?? 0) + 1);
  });
  const result = [...cutOff.values()].some((size) => size > maxPocket);
  known.byPlaces.set(key, result);
  return result;
}

/** The answers of `mainPartBeside` for each grid, by rectangle, until its blocked tiles change. */
const mainParts = new WeakMap<
  BlockedGrid,
  { version: number; byRect: Map<string, (x: number, y: number) => boolean> }
>();

/**
 * Says of each free tile whether it is in the part of the map that a building is on the
 * edge of, the largest one if the building separates several. That is the part `pushAside`
 * keeps units in. If the building has no free tile next to it, every free tile counts.
 *
 * The map is searched only once for a rectangle while the blocked tiles stay the same, so
 * a unit waiting at a blocked exit can ask every tick.
 */
export function mainPartBeside(
  grid: BlockedGrid,
  rect: TileRect,
): (x: number, y: number) => boolean {
  let known = mainParts.get(grid);
  if (known?.version !== grid.version) {
    known = { version: grid.version, byRect: new Map() };
    mainParts.set(grid, known);
  }
  const key = `${rect.x},${rect.y},${rect.width},${rect.height}`;
  let isInPart = known.byRect.get(key);
  if (!isInPart) known.byRect.set(key, (isInPart = findMainPart(grid, rect)));
  return isInPart;
}

/** The largest part of each grid, until its blocked tiles change. */
const largestParts = new WeakMap<
  BlockedGrid,
  { version: number; isInPart: (x: number, y: number) => boolean }
>();

/**
 * Says of each tile whether it is free and in the largest connected part of the map. A place
 * closed off by rock or buildings isn't (AC-BLD-002.10). The map is searched only once while
 * the blocked tiles stay the same, so this can be asked every tick.
 */
export function largestPart(grid: BlockedGrid): (x: number, y: number) => boolean {
  const known = largestParts.get(grid);
  if (known?.version === grid.version) return known.isInPart;
  const { labels, sizes } = labelRegions(grid, (x, y) => isBlocked(grid, x, y));
  const part = sizes.indexOf(Math.max(...sizes));
  const isInPart = (x: number, y: number) =>
    !isBlocked(grid, x, y) && labels[tileIndex(grid, x, y)] === part;
  largestParts.set(grid, { version: grid.version, isInPart });
  return isInPart;
}

function findMainPart(grid: BlockedGrid, rect: TileRect): (x: number, y: number) => boolean {
  const isInRect = (x: number, y: number) =>
    x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
  const before = labelRegions(grid, (x, y) => isBlocked(grid, x, y) && !isInRect(x, y));
  const after = labelRegions(grid, (x, y) => isBlocked(grid, x, y));
  const part = largestPieces(before, after).get(
    before.labels[tileIndex(grid, rect.x, rect.y)] as number,
  );
  return (x, y) =>
    !isBlocked(grid, x, y) && (part === undefined || after.labels[tileIndex(grid, x, y)] === part);
}
