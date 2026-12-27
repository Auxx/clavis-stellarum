import { unitSpeedOf } from '../bonuses';
import { footprintOf } from '../buildings/building';
import { TICK_RATE } from '../clock';
import type { TileRect } from '../map/map-checks';
import { inBounds, type TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { hasRoomToWalk } from '../path/clear-walk';
import { findPath } from '../path/find-path';
import { queryRadius } from '../spatial-grid';
import { clearanceOf, isTooNearRock, keepOffRock } from './rock-clearance';
import { stepToPlace, tileUnder } from './mech';
import { separateUnits } from './separation';
import {
  isUnderway,
  type Point,
  settle,
  startTravel,
  stopHere,
  type Travel,
  type Unit,
} from './unit';
import { indexUnits, type UnitIndex } from './unit-index';
import { MAX_UNIT_RADIUS, TURN_RATE, UNIT_RADIUS } from './unit-sizes';

/** How many paths are searched in one tick. The other units wait for the next ones. */
const SEARCHES_PER_TICK = 4;
/**
 * After this many ticks without coming nearer, a unit goes on to its next point as soon as
 * nothing is in the way, even without room beside it. Others in the crowd keep it from the
 * point. Alone, a unit takes less than this to turn.
 */
const HELD_UP_TICKS = TICK_RATE / 2;
/** What counts as coming nearer to a point, in tiles. Less than any unit moves in a tick. */
const PROGRESS = 0.02;
/** After this many ticks without coming nearer, a unit looks for a new path. */
const STUCK_TICKS = 2 * TICK_RATE;
/** This near its target, a unit that can't come nearer stops after a shorter time. */
const CLOSE_ENOUGH = 1.5;
const CLOSE_STUCK_TICKS = TICK_RATE;
/** A unit that hasn't got a tile farther in this many ticks gives up. */
const GIVE_UP_TICKS = 30 * TICK_RATE;
/** The same for a unit going back to its place, which matters less than an order. */
const RETURN_GIVE_UP_TICKS = 5 * TICK_RATE;
/** A unit whose hull is off by less than this faces its point, in radians. Only rounding. */
const FACING = 1e-9;
/** A unit this near its place is in it, in tiles. */
const IN_PLACE = 0.02;
/**
 * A unit pushed less than this from its place stays there, in tiles. In a tight crowd,
 * units that all went back exactly would push each other for ever.
 */
const NUDGE = 0.1;
/**
 * A unit that made way waits until nobody is on their way within this many tiles. More
 * than it takes to touch, because a push is passed on through a crowd.
 */
const WAY_CLEAR = 3;

const nearby: number[] = [];

/**
 * Moves every unit that is going somewhere, turns it, and keeps units apart.
 * Must run after the previous positions have been remembered.
 */
export function moveUnits(state: MissionState): void {
  const index = indexUnits(state);
  for (const unit of state.units) {
    // A destroyed unit goes nowhere, and a deployed mech only to the middle of its tile.
    if (unit.deployed) stepToPlace(unit);
    else if (unit.health > 0 && !isUnderway(unit)) goBackToPlace(state, index, unit);
  }
  searchPaths(state);
  for (const unit of state.units) {
    const { travel } = unit;
    if (travel?.path && !travel.paused) follow(state, unit, travel, travel.path);
  }
  separateUnits(state, index);
}

/** Starts, or puts off, the way back of a unit that made way for another (AC-UNT-003.6). */
function goBackToPlace(state: MissionState, index: UnitIndex, unit: Unit): void {
  const { hold } = unit;
  const pushed = Math.hypot(unit.x - hold.x, unit.y - hold.y);
  if (pushed <= IN_PLACE) {
    unit.travel = null;
    return;
  }
  if (hasTrafficNear(index, unit, unit.x, unit.y) || hasTrafficNear(index, unit, hold.x, hold.y)) {
    unit.travel = null;
    return;
  }
  if ((!unit.travel && pushed < NUDGE) || isTaken(index, unit)) {
    endTravel(unit);
    return;
  }
  if (!unit.travel) startTravel(unit, hold.x, hold.y, true);
}

function hasTrafficNear(index: UnitIndex, unit: Unit, x: number, y: number): boolean {
  queryRadius(index.grid, x, y, WAY_CLEAR, nearby);
  return nearby.some((id) => id !== unit.id && isUnderway(index.byId.get(id) as Unit));
}

/**
 * Whether another unit has taken the place of this one: it stands there and means to
 * stay. One that only made way itself will leave again.
 */
function isTaken(index: UnitIndex, unit: Unit): boolean {
  const { hold } = unit;
  const radius = UNIT_RADIUS[unit.type];
  queryRadius(index.grid, hold.x, hold.y, radius + MAX_UNIT_RADIUS, nearby);
  return nearby.some((id) => {
    if (id === unit.id) return false;
    const other = index.byId.get(id) as Unit;
    const apart = radius + UNIT_RADIUS[other.type] - IN_PLACE;
    return (
      Math.hypot(other.x - hold.x, other.y - hold.y) < apart &&
      Math.hypot(other.hold.x - hold.x, other.hold.y - hold.y) < apart
    );
  });
}

/** Finds the way for units that have none, or whose way may have changed (AC-UNT-003.5). */
function searchPaths(state: MissionState): void {
  let left = SEARCHES_PER_TICK;
  // Those that stand waiting go first. The others follow their old path until then.
  for (const waiting of [true, false]) {
    for (const unit of state.units) {
      if (left === 0) return;
      const { travel } = unit;
      if (!travel || (travel.path === null) !== waiting) continue;
      if (travel.pathVersion === state.blocked.version) continue;
      search(state, unit, travel);
      left--;
    }
  }
}

function search(state: MissionState, unit: Unit, travel: Travel): void {
  const start = tileOf(unit);
  if (!inBounds(state.blocked, start.x, start.y)) {
    endTravel(unit);
    return;
  }
  const target = tileOf(travel);
  const mech = targetMech(state, unit, travel);
  const goal = mech ? tileUnder(mech) : targetBuilding(state, unit, travel);
  const tiles = findPath(state.blocked, start, target, goal);
  if (mech) stepBeside(state, tiles, start, target);
  const end = tiles.at(-1) ?? start;
  const path = tiles.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }));
  const clearance = clearanceOf(unit);
  if (end.x === target.x && end.y === target.y) {
    // The way ends at the exact place, and not in the middle of its tile.
    const place = { x: travel.x, y: travel.y };
    keepOffRock(state.blocked, place, clearance);
    if (hasRoomToWalk(state.blocked, path.at(-2) ?? unit, place, clearance)) path.pop();
    path.push(place);
  } else if (path.length === 0) {
    endTravel(unit);
    return;
  }
  // The path starts in the middle of the tile. From elsewhere in it, the way to the first
  // point can lead too near to a corner.
  const [first] = path;
  if (first && !hasRoomToWalk(state.blocked, unit, first, clearance)) {
    path.unshift(wayIn(state, unit, travel, first, { x: start.x + 0.5, y: start.y + 0.5 }));
  }
  travel.path = path;
  travel.pathVersion = state.blocked.version;
  goToPoint(travel, 0);
}

/**
 * Where a unit goes first when it has no room to go straight to the first point of its new
 * path: on to the point it was going to, or else to the middle of its tile. That can be
 * behind it, so that it would turn round for nothing whenever it looks for a new path.
 */
function wayIn(
  state: MissionState,
  unit: Unit,
  travel: Travel,
  first: Point,
  middle: Point,
): Point {
  const heading = travel.path?.[travel.next];
  if (!heading) return middle;
  const clearance = clearanceOf(unit);
  const isDetour = lengthVia(unit, heading, first) > lengthVia(unit, middle, first);
  return !isDetour &&
    hasRoomToWalk(state.blocked, unit, heading, clearance) &&
    hasRoomToWalk(state.blocked, heading, first, clearance)
    ? heading
    : middle;
}

function lengthVia(from: Point, via: Point, to: Point): number {
  return Math.hypot(via.x - from.x, via.y - from.y) + Math.hypot(to.x - via.x, to.y - via.y);
}

/**
 * The tiles of the building that a unit is on its way to attack, repair or hijack, if it is. One out
 * of sight may be gone, but the way there mustn't tell (D-27.4).
 */
function targetBuilding(state: MissionState, unit: Unit, travel: Travel): TileRect | undefined {
  const { order } = unit;
  if (!order || order.type === 'move' || travel.returning) return undefined;
  const remembered = order.type === 'repair' ? null : order.remembered;
  const building = remembered ?? state.buildings.find(({ id }) => id === order.targetId);
  return building && footprintOf(building);
}

/** The deployed mech that a unit is on its way to attack or repair, if it is. Its tile is blocked. */
function targetMech({ units }: MissionState, { order }: Unit, travel: Travel): Unit | undefined {
  if ((order?.type !== 'attack' && order?.type !== 'repair') || travel.returning) return undefined;
  return units.find(({ id, deployed }) => id === order.targetId && deployed);
}

/**
 * Leads a path that ends at the corner of a blocked tile on to one of its sides, because what bites
 * doesn't reach the middle of the tile from there.
 */
function stepBeside(
  state: MissionState,
  tiles: TilePosition[],
  start: TilePosition,
  target: TilePosition,
): void {
  const end = tiles.at(-1) ?? start;
  if (Math.abs(end.x - target.x) !== 1 || Math.abs(end.y - target.y) !== 1) return;
  const sides = [
    { x: end.x, y: target.y },
    { x: target.x, y: end.y },
  ];
  const side = sides.find(({ x, y }) => !isBlocked(state.blocked, x, y));
  if (side) tiles.push(side);
}

function goToPoint(travel: Travel, next: number): void {
  travel.next = next;
  travel.nearest = Infinity;
  travel.stuckTicks = 0;
}

function tileOf({ x, y }: { x: number; y: number }): TilePosition {
  return { x: Math.floor(x), y: Math.floor(y) };
}

/** Moves a unit one tick along its path. */
function follow(
  state: MissionState,
  unit: Unit,
  travel: Travel,
  path: NonNullable<Travel['path']>,
): void {
  skipPoints(state, unit, travel, path);
  const point = path[travel.next];
  if (!point) return;
  const dx = point.x - unit.x;
  const dy = point.y - unit.y;
  const distance = Math.hypot(dx, dy);
  const step = unitSpeedOf(state, unit.type, unit.faction) / TICK_RATE;
  const isLast = travel.next === path.length - 1;
  let isFacing = true;

  if (distance > 0) {
    const direction = Math.atan2(dy, dx);
    const turn = TURN_RATE[unit.type] / TICK_RATE;
    unit.hullAngle = turnTowards(unit.hullAngle, direction, turn);
    // With a target, the attack system turns the turret instead.
    if (unit.targetId === null) {
      unit.turretAngle = turnTowards(unit.turretAngle, unit.hullAngle, turn);
    }
    // Slower while it still has to turn, and not at all while it faces away.
    const facing = Math.max(0, Math.cos(direction - unit.hullAngle));
    const moved = Math.min(step * facing, distance);
    isFacing = Math.abs(normalise(direction - unit.hullAngle)) < FACING;
    if (isFacing || travel.returning) {
      unit.x += (dx / distance) * moved;
      unit.y += (dy / distance) * moved;
    } else {
      driveCurve(state, unit, point, moved);
    }
    if (facing < 0.5) return;
  }
  if (isLast && distance <= step && (isFacing || travel.returning)) {
    endTravel(unit);
    return;
  }
  checkProgress(unit, travel, distance, isLast);
}

/**
 * Moves a unit the way it faces while it still turns towards its point (AC-UNT-003.7). It
 * stands and only turns where a curve doesn't work (D-14.6).
 */
function driveCurve(state: MissionState, unit: Unit, point: Point, moved: number): void {
  const dx = point.x - unit.x;
  const dy = point.y - unit.y;
  const cos = Math.cos(unit.hullAngle);
  const sin = Math.sin(unit.hullAngle);
  // It would circle for ever round a point inside the circle that it drives at this speed.
  // The step itself counts too, or it could end just beside the point and spin round to it.
  const radius = (moved * TICK_RATE) / TURN_RATE[unit.type];
  const distance = Math.hypot(dx, dy);
  const across = Math.abs(dy * cos - dx * sin);
  if (distance < moved + (2 * radius * across) / distance) return;
  const next = { x: unit.x + cos * moved, y: unit.y + sin * moved };
  // It needs room there, and on the way from there to the point.
  const clearance = clearanceOf(unit);
  if (isTooNearRock(state.blocked, next, clearance)) return;
  if (!hasRoomToWalk(state.blocked, next, point, clearance)) return;
  unit.x = next.x;
  unit.y = next.y;
}

/** Goes for the farthest next point it has room to walk to, so a crowd doesn't queue for the same corner. */
function skipPoints(
  state: MissionState,
  unit: Unit,
  travel: Travel,
  path: NonNullable<Travel['path']>,
): void {
  for (;;) {
    const point = path[travel.next];
    const after = path[travel.next + 1];
    if (!point || !after) return;
    const isThere = Math.hypot(point.x - unit.x, point.y - unit.y) <= IN_PLACE;
    const clearance = travel.stuckTicks < HELD_UP_TICKS ? clearanceOf(unit) : 0;
    if (!isThere && !hasRoomToWalk(state.blocked, unit, after, clearance)) return;
    goToPoint(travel, travel.next + 1);
  }
}

/** Notices when a unit isn't getting anywhere, and does something about it. */
function checkProgress(unit: Unit, travel: Travel, distance: number, isLast: boolean): void {
  if (Math.hypot(unit.x - travel.anchorX, unit.y - travel.anchorY) >= 1) {
    travel.anchorX = unit.x;
    travel.anchorY = unit.y;
    travel.anchorTicks = 0;
  } else if (++travel.anchorTicks >= (travel.returning ? RETURN_GIVE_UP_TICKS : GIVE_UP_TICKS)) {
    endTravel(unit);
    return;
  }
  if (distance <= travel.nearest - PROGRESS) {
    travel.nearest = distance;
    travel.stuckTicks = 0;
    return;
  }
  travel.stuckTicks++;
  // One that goes back waits longer, because others in its way may be going back too.
  const isClose = isLast && !travel.returning && distance < CLOSE_ENOUGH;
  if (isClose && travel.stuckTicks >= CLOSE_STUCK_TICKS) {
    endTravel(unit);
  } else if (travel.stuckTicks >= STUCK_TICKS) {
    travel.pathVersion = -1;
    travel.stuckTicks = 0;
  }
}

/**
 * Ends a unit's travel, because it has arrived or can't get nearer. A move order is
 * done with that. Any other order lasts as long as its target.
 */
function endTravel(unit: Unit): void {
  if (unit.order && unit.order.type !== 'move') stopHere(unit);
  else settle(unit);
}

/** An angle turned towards another by at most `most`, the shorter way, within half a turn of 0. */
export function turnTowards(angle: number, target: number, most: number): number {
  const difference = normalise(target - angle);
  if (Math.abs(difference) <= most) return normalise(target);
  return normalise(angle + Math.sign(difference) * most);
}

function normalise(angle: number): number {
  const turn = 2 * Math.PI;
  const rest = angle % turn;
  if (rest > Math.PI) return rest - turn;
  if (rest <= -Math.PI) return rest + turn;
  return rest;
}
