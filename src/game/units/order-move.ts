import { type TilePosition, tileIndex } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import type { UnitType } from '../values';
import { clearanceOf, keepOffRock } from './rock-clearance';
import { type Point, startTravel, type Unit } from './unit';
import { UNIT_RADIUS } from './unit-sizes';

/** A place that is taken by a unit, or will be. */
export interface Place extends Point {
  radius: number;
}

const STEPS: readonly TilePosition[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

/** Rounding must not make places that just touch count as overlapping. */
const TOLERANCE = 1e-6;

/**
 * Orders units to a point. Each gets a place of its own on free ground round it, the
 * unit nearest to the point first, so that they don't overlap (AC-UNT-003.3).
 * Replaces the orders they had. Ids of units that are gone are ignored.
 */
export function orderMove(
  state: MissionState,
  unitIds: readonly number[],
  x: number,
  y: number,
): void {
  const ids = new Set(unitIds);
  const units = state.units.filter((unit) => ids.has(unit.id));
  const away = (unit: Unit) => Math.hypot(unit.x - x, unit.y - y);
  units.sort((a, b) => away(a) - away(b) || a.id - b.id);
  const taken = state.units.filter((unit) => !ids.has(unit.id)).map(placeOf);

  // Units that are walled off from each other can get to different places.
  let left = units;
  for (let [first] = left; first; [first] = left) {
    const area = areaRound(state, first);
    const together = left.filter((unit) => unit === first || area.has(tileOf(state, unit)));
    left = left.filter((unit) => !together.includes(unit));

    const centre = reachablePoint(state, first, x, y);
    const spots = spotsRound(state, centre, 4 * state.units.length + 32);
    const tried = new Map<UnitType, number>();
    for (const unit of together) {
      const spot = findSpot(state, unit, spots, taken, tried) ?? centre;
      taken.push({ x: spot.x, y: spot.y, radius: UNIT_RADIUS[unit.type] });
      unit.order = { type: 'move', x: spot.x, y: spot.y };
      startTravel(unit, spot.x, spot.y);
    }
  }
}

function tileOf(state: MissionState, { x, y }: Point): number {
  return tileIndex(state.blocked, Math.floor(x), Math.floor(y));
}

/** The indexes of all tiles a unit can walk to. */
function areaRound(state: MissionState, unit: Unit): Set<number> {
  const area = new Set<number>([tileOf(state, unit)]);
  const queue: TilePosition[] = [{ x: Math.floor(unit.x), y: Math.floor(unit.y) }];
  // A for-of over an array also visits the items pushed while looping.
  for (const tile of queue) {
    for (const step of STEPS) {
      const x = tile.x + step.x;
      const y = tile.y + step.y;
      const index = tileIndex(state.blocked, x, y);
      if (isBlocked(state.blocked, x, y) || area.has(index)) continue;
      area.add(index);
      queue.push({ x, y });
    }
  }
  return area;
}

/** Where a unit will stand once it is where it is going. */
export function placeOf(unit: Unit): Place {
  const { x, y } = unit.travel ?? unit.hold;
  return { x, y, radius: UNIT_RADIUS[unit.type] };
}

/** The point itself, or the nearest one the unit can get to (AC-UNT-003.2). */
export function reachablePoint(state: MissionState, unit: Unit, x: number, y: number): Point {
  const { width, height } = state.blocked;
  const tile = (value: number, size: number) => Math.min(Math.max(Math.floor(value), 0), size - 1);
  const start = { x: tile(unit.x, width), y: tile(unit.y, height) };
  const target = { x: tile(x, width), y: tile(y, height) };
  const end = findPath(state.blocked, start, target).at(-1) ?? start;
  if (end.x === Math.floor(x) && end.y === Math.floor(y)) return { x, y };
  return { x: end.x + 0.5, y: end.y + 0.5 };
}

/**
 * About `count` points one tile apart round the centre, nearest first. Only those that
 * can be walked to from it, so nobody is sent to the other side of a wall.
 */
export function spotsRound(state: MissionState, centre: Point, count: number): Point[] {
  const seen = new Set<string>(['0,0']);
  const spots: Point[] = [];
  const queue: TilePosition[] = [{ x: 0, y: 0 }];
  // A for-of over an array also visits the items pushed while looping.
  for (const offset of queue) {
    spots.push({ x: centre.x + offset.x, y: centre.y + offset.y });
    if (spots.length >= count) break;
    for (const step of STEPS) {
      const next = { x: offset.x + step.x, y: offset.y + step.y };
      const key = `${next.x},${next.y}`;
      const tileX = Math.floor(centre.x + next.x);
      const tileY = Math.floor(centre.y + next.y);
      if (seen.has(key) || isBlocked(state.blocked, tileX, tileY)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  const away = (spot: Point) => Math.hypot(spot.x - centre.x, spot.y - centre.y);
  return spots.sort((a, b) => away(a) - away(b));
}

/**
 * The nearest spot where the unit overlaps no place that is taken. Places are only ever
 * added, so what was no good for one unit is no good for the next of its type. `tried` holds
 * how many spots each type is through with, which keeps a large group cheap (NF-4.3).
 */
export function findSpot(
  state: MissionState,
  unit: Unit,
  spots: readonly Point[],
  taken: readonly Place[],
  tried: Map<UnitType, number>,
): Point | undefined {
  const radius = UNIT_RADIUS[unit.type];
  for (let i = tried.get(unit.type) ?? 0; i < spots.length; i++) {
    const { x, y } = spots[i] as Point;
    const spot = { x, y };
    keepOffRock(state.blocked, spot, clearanceOf(unit));
    const isFree = taken.every(
      (place) =>
        Math.hypot(place.x - spot.x, place.y - spot.y) >= place.radius + radius - TOLERANCE,
    );
    tried.set(unit.type, i + 1);
    if (isFree) return spot;
  }
  return undefined;
}
