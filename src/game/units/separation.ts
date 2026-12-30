import { hasGivenUp } from '../enemy/gave-up';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { queryRadius } from '../spatial-grid';
import { clearanceOf, keepOffRock } from './rock-clearance';
import { isUnderway, type Point, type Unit } from './unit';
import type { UnitIndex } from './unit-index';
import { MAX_UNIT_RADIUS, UNIT_RADIUS } from './unit-sizes';

/** Pushing one pair apart can push another together, so it is done a few times. */
const PASSES = 4;
/** How much farther than touching to look, because units move while they are separated. */
const MARGIN = 0.3;
/**
 * How near two units on their way may come, as a share of the distance at which
 * they touch. Squeezing past each other keeps a crowd from locking up in a gap.
 */
const SQUEEZE = 0.8;
/** How far units go sideways round each other, as a share of how much they overlap. */
const SIDESTEP = 0.5;
/** The farthest a unit is pushed in one pass, less than the clearance to rock. */
const MAX_PUSH = 0.3;

// Scratch space, not mission state.
const nearby: number[] = [];
const firsts: Unit[] = [];
const seconds: Unit[] = [];
const before: Point = { x: 0, y: 0 };

/**
 * Pushes overlapping units apart and off rock (AC-UNT-003.3). A unit that stands
 * still makes way for one of its own faction that is on its way (AC-UNT-003.6),
 * but not for an enemy.
 */
export function separateUnits(state: MissionState, index: UnitIndex): void {
  firsts.length = 0;
  seconds.length = 0;
  for (const unit of state.units) {
    const reach = UNIT_RADIUS[unit.type] + MAX_UNIT_RADIUS + MARGIN;
    queryRadius(index.grid, unit.x, unit.y, reach, nearby);
    for (const id of nearby) {
      if (id <= unit.id) continue;
      const other = index.byId.get(id) as Unit;
      // A deployed mech never makes way, and others keep off its tile as off a building's.
      if (unit.deployed || other.deployed) continue;
      if (stayAsTheyStand(state, unit, other)) continue;
      firsts.push(unit);
      seconds.push(other);
    }
  }
  for (let pass = 0; pass < PASSES; pass++) {
    for (let i = 0; i < firsts.length; i++) {
      pushApart(state, firsts[i] as Unit, seconds[i] as Unit);
    }
    for (const unit of state.units) keepOffRock(state.blocked, unit, clearanceOf(unit));
  }
}

/**
 * Whether two units stand as they are, however close: those of a side that has given up, which stopped
 * in a crowd and stay where they are (AC-WAR-011.6). Traffic still pushes them aside.
 */
function stayAsTheyStand(state: MissionState, a: Unit, b: Unit): boolean {
  if (!hasGivenUp(state, a.faction) || !hasGivenUp(state, b.faction)) return false;
  return !isUnderway(a) && !isUnderway(b);
}

function pushApart(state: MissionState, a: Unit, b: Unit): void {
  const aUnderway = isUnderway(a);
  const bUnderway = isUnderway(b);
  const touching = UNIT_RADIUS[a.type] + UNIT_RADIUS[b.type];
  const apart = aUnderway && bUnderway ? touching * SQUEEZE : touching;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= apart) return;
  // Units in exactly the same place have to go some way.
  dx = distance > 0 ? dx / distance : 1;
  dy = distance > 0 ? dy / distance : 0;
  const overlap = apart - distance;

  const share = shareOf(a, aUnderway, b, bUnderway);
  let ax = -dx * overlap * share;
  let ay = -dy * overlap * share;
  let bx = dx * overlap * (1 - share);
  let by = dy * overlap * (1 - share);

  // Without a step to the side, two units that meet head-on would stop each other.
  const friends = a.faction === b.faction;
  const aside = overlap * SIDESTEP;
  if (a.travel) {
    const side = sideToPass(a, dx, dy);
    if (side !== undefined) {
      ax += side.x * aside;
      ay += side.y * aside;
      if (friends && aUnderway && !bUnderway) {
        bx -= side.x * aside;
        by -= side.y * aside;
      }
    }
  }
  if (b.travel) {
    const side = sideToPass(b, -dx, -dy);
    if (side !== undefined) {
      bx += side.x * aside;
      by += side.y * aside;
      if (friends && bUnderway && !aUnderway) {
        ax -= side.x * aside;
        ay -= side.y * aside;
      }
    }
  }
  push(state, a, ax, ay);
  push(state, b, bx, by);
}

/** How much of the way apart `a` goes. `b` goes the rest. */
function shareOf(a: Unit, aUnderway: boolean, b: Unit, bUnderway: boolean): number {
  if (aUnderway !== bUnderway) {
    if (a.faction !== b.faction) return aUnderway ? 1 : 0;
    return aUnderway ? 0.2 : 0.8;
  }
  // A unit that goes back to its place doesn't push others out of theirs.
  if (!aUnderway && (a.travel === null) !== (b.travel === null)) return a.travel ? 1 : 0;
  return 0.5;
}

const side: Point = { x: 0, y: 0 };

/**
 * The direction in which a unit passes another that is in the direction (`dx`,
 * `dy`) from it: to its right, unless the other is on that side. Undefined if the
 * other isn't ahead. The result is reused by the next call.
 */
function sideToPass(unit: Unit, dx: number, dy: number): Point | undefined {
  const travel = unit.travel;
  const goal = travel?.path?.[travel.next];
  if (!goal) return undefined;
  const gx = goal.x - unit.x;
  const gy = goal.y - unit.y;
  const length = Math.hypot(gx, gy);
  if (length === 0 || gx * dx + gy * dy <= 0) return undefined;
  // Y points down, so (-gy, gx) is to the right of (gx, gy).
  const otherIsRight = (gx * dy - gy * dx) / length > 1e-9;
  const sign = otherIsRight ? -1 : 1;
  side.x = (-gy / length) * sign;
  side.y = (gx / length) * sign;
  return side;
}

/** Moves a unit, but never from a free tile onto a blocked one. */
function push(state: MissionState, unit: Unit, dx: number, dy: number): void {
  const length = Math.hypot(dx, dy);
  if (length === 0) return;
  const scale = Math.min(1, MAX_PUSH / length);
  const wasFree = !isBlocked(state.blocked, Math.floor(unit.x), Math.floor(unit.y));
  before.x = unit.x;
  before.y = unit.y;
  unit.x += dx * scale;
  unit.y += dy * scale;
  if (wasFree && isBlocked(state.blocked, Math.floor(unit.x), Math.floor(unit.y))) {
    unit.x = before.x;
    unit.y = before.y;
  }
}
