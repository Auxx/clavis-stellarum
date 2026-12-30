import { buildingHealthOf, fullHealthOf, type WithBonuses } from '../bonuses';
import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { TICK_RATE, secondsToTicks } from '../clock';
import { findTarget, headFor, isWithin } from '../combat/attack';
import { hasGivenUp } from '../enemy/gave-up';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { queryRadius } from '../spatial-grid';
import { VALUES } from '../values';
import { turnTowards } from './movement';
import {
  isUnit,
  isUnderway,
  type Point,
  type RepairOrder,
  settle,
  startTravel,
  stopHere,
  type Unit,
} from './unit';
import { indexUnits, type UnitIndex } from './unit-index';
import { isAlive } from './unit-traits';
import { MAX_UNIT_RADIUS, TURN_RATE, UNIT_RADIUS } from './unit-sizes';

const { perSecond, reach, searchRange } = VALUES.repair;

/** How long a bot without work waits between two looks for some, in ticks. */
const SEARCH_TICKS = secondsToTicks(0.25);
/** How many tiles beyond its search range a bot may go round to get to what it found. */
const DETOUR = 3;
/** The tiles from the middle to the edge of the square that a bot looks for a way in. */
const HALF_SQUARE = Math.ceil(searchRange) + DETOUR;
const SQUARE = 2 * HALF_SQUARE + 1;
/** How far a target may get from where a bot heads before it heads anew, in tiles. */
const REAIM = 1;
/**
 * How far beyond reach a bot may be of a target that drives, in tiles, and still count as
 * repairing it. It stops to repair and then has to catch up, several times a second.
 */
const CATCH_UP = 0.5;
/** A bot this near its place is in it, in tiles. */
const IN_PLACE = 0.05;

const STEPS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

// Scratch space, not mission state.
const nearby: number[] = [];
const candidates: (Unit | Building)[] = [];
const distances = new Map<Unit | Building, number>();
/** Which tiles of the square the last search reached, as the value of `reached`. */
const seen = new Uint32Array(SQUARE * SQUARE);
let reached = 0;
const queue: number[] = [];
/** The top-left tile of the square of the last flood. */
let left = 0;
let top = 0;
const probe: Point = { x: 0, y: 0 };

/** The most health a unit or building has. */
function fullHealth(state: WithBonuses, target: Unit | Building): number {
  return isUnit(target)
    ? fullHealthOf(state, target)
    : buildingHealthOf(state, target.type, target.faction);
}

/**
 * Whether something is in a state that a bot can repair: it still stands, is damaged, is not
 * alive and, if a building, is finished (AC-UNT-008.5) and no head office (AC-BLD-011.1).
 */
export function isRepairable(state: WithBonuses, target: Unit | Building): boolean {
  if (target.health <= 0 || target.health >= fullHealth(state, target)) return false;
  if (isUnit(target)) return !isAlive(target.type);
  return target.finished && target.type !== 'headOffice';
}

/**
 * Whether a bot can repair a target now: something repairable of its own faction, and not the
 * bot itself (AC-UNT-008.4, AC-UNT-008.5).
 */
function canRepair(state: WithBonuses, bot: Unit, target: Unit | Building): boolean {
  return target !== bot && target.faction === bot.faction && isRepairable(state, target);
}

/**
 * What a bot is repairing now, for the app to show (AC-UNT-008.6): the target of its order,
 * once it is within reach, or as good as that while the target drives.
 */
export function repairedBy(state: MissionState, bot: Unit): Unit | Building | undefined {
  const { order } = bot;
  if (bot.health <= 0 || order?.type !== 'repair') return undefined;
  const target = findById(state, order.targetId);
  if (!target || !canRepair(state, bot, target)) return undefined;
  const near = isUnit(target) && isUnderway(target) ? reach + CATCH_UP : reach;
  return distanceTo(bot, target) <= near ? target : undefined;
}

function findById(state: MissionState, id: number): Unit | Building | undefined {
  for (const unit of state.units) if (unit.id === id) return unit;
  for (const building of state.buildings) if (building.id === id) return building;
  return undefined;
}

/** How far a point is from the edge of a target, in tiles. Used for reach and search range. */
function distanceTo(from: Point, target: Unit | Building): number {
  if (!isUnit(target)) return distanceToBuilding(target, from);
  return Math.hypot(from.x - target.x, from.y - target.y) - UNIT_RADIUS[target.type];
}

/**
 * Orders a repair bot to repair a unit or building, in place of what it did before and of
 * work it found by itself. A command that can't be done changes nothing, so that a tap on the
 * wrong thing doesn't stop the bot (AC-UNT-008.5). Other units ignore it.
 */
export function orderRepair(state: MissionState, bot: Unit, targetId: number): void {
  if (bot.type !== 'repairBot') return;
  const target = findById(state, targetId);
  if (!target || !canRepair(state, bot, target)) return;
  endOwnWork(bot);
  bot.order = { type: 'repair', targetId, chase: null };
  stopHere(bot);
}

/**
 * Ends the work that a repair bot found by itself, because the player gave it another order.
 * Without it, the bot would go back to where it worked from after that order.
 */
export function endOwnWork(bot: Unit): void {
  delete bot.workHome;
}

/**
 * Has repair bots repair what they were ordered to, and look for work when they have none
 * (REQ-UNT-008). Must run after everything that damages, so that a unit that is destroyed
 * in the tick is not saved, and before what is destroyed is removed.
 */
export function repair(state: MissionState): void {
  let index: UnitIndex | undefined;
  for (const bot of state.units) {
    if (bot.type !== 'repairBot' || bot.health <= 0 || hasGivenUp(state, bot.faction)) continue;
    index ??= indexUnits(state);
    if (bot.order?.type === 'repair') work(state, index, bot, bot.order);
    else if (bot.order === null) idle(state, index, bot);
  }
}

/** One tick of a repair order: goes to the target, and repairs it once it is within reach. */
function work(state: MissionState, index: UnitIndex, bot: Unit, order: RepairOrder): void {
  const target = findTarget(state, index, order.targetId);
  const { workHome } = bot;
  if (
    !target ||
    !canRepair(state, bot, target) ||
    (workHome && distanceTo(workHome, target) > searchRange)
  ) {
    finish(bot);
    return;
  }
  if (distanceTo(bot, target) > reach) {
    const moved = !order.chase || !isWithin(order.chase, target, REAIM);
    headFor(state, bot, order, isUnit(target) ? target : middleOf(target), moved);
    return;
  }
  order.chase = null;
  stopHere(bot);
  face(bot, isUnit(target) ? target : middleOf(target));
  const full = fullHealth(state, target);
  target.health = Math.min(full, target.health + perSecond / TICK_RATE);
  if (target.health >= full) finish(bot);
}

/**
 * Ends a repair order. A bot that took the work itself goes back to its place. That is
 * no `returning` travel, which would wait while others drive by. One that was ordered stays
 * where it is.
 */
function finish(bot: Unit): void {
  const { workHome } = bot;
  if (!workHome) {
    settle(bot);
    return;
  }
  bot.order = null;
  if (Math.hypot(bot.x - workHome.x, bot.y - workHome.y) <= IN_PLACE) {
    // It may have been about to set off, still turning on the spot.
    bot.travel = null;
    bot.hold = workHome;
    endOwnWork(bot);
    return;
  }
  startTravel(bot, workHome.x, workHome.y);
}

/** Turns a standing bot to what it works on. It has no turret. */
export function face(bot: Unit, point: Point): void {
  const direction = Math.atan2(point.y - bot.y, point.x - bot.x);
  bot.hullAngle = turnTowards(bot.hullAngle, direction, TURN_RATE[bot.type] / TICK_RATE);
  bot.turretAngle = bot.hullAngle;
}

/** A bot with no order: ends its way back once it is there, and looks for work every few ticks. */
function idle(state: MissionState, index: UnitIndex, bot: Unit): void {
  const { workHome } = bot;
  // Arrived, or gave up on the way: where it stands is its place now.
  if (workHome && !bot.travel) endOwnWork(bot);
  const isBusy = !bot.workHome && isUnderway(bot);
  if (isBusy || (state.tick + bot.id) % SEARCH_TICKS !== 0) return;
  const target = findWork(state, index, bot, bot.workHome ?? bot.hold);
  if (!target) return;
  bot.workHome ??= { x: bot.hold.x, y: bot.hold.y };
  bot.order = { type: 'repair', targetId: target.id, chase: null };
}

/**
 * The nearest to the bot of what it can repair within the search range of a place, and can
 * get to. Of two as near, the one with the lower id.
 */
function findWork(
  state: MissionState,
  index: UnitIndex,
  bot: Unit,
  place: Point,
): Unit | Building | undefined {
  candidates.length = 0;
  distances.clear();
  queryRadius(index.grid, place.x, place.y, searchRange + MAX_UNIT_RADIUS, nearby);
  for (const id of nearby) {
    const unit = index.byId.get(id) as Unit;
    if (canRepair(state, bot, unit) && distanceTo(place, unit) <= searchRange)
      candidates.push(unit);
  }
  for (const building of state.buildings) {
    if (canRepair(state, bot, building) && distanceTo(place, building) <= searchRange) {
      candidates.push(building);
    }
  }
  if (candidates.length === 0) return undefined;
  for (const candidate of candidates) distances.set(candidate, distanceTo(bot, candidate));
  candidates.sort((a, b) => (distances.get(a) ?? 0) - (distances.get(b) ?? 0) || a.id - b.id);
  floodFrom(state, bot, place);
  return candidates.find(isReachable);
}

/**
 * Finds the free tiles that a bot can walk to from where it stands, without going farther
 * than a few tiles beyond its search range. Otherwise it would go a long way round to what is
 * behind rock, or stand waiting for what it can't get to.
 */
function floodFrom(state: MissionState, bot: Unit, place: Point): void {
  reached++;
  queue.length = 0;
  left = Math.floor(place.x) - HALF_SQUARE;
  top = Math.floor(place.y) - HALF_SQUARE;
  const start = slot(Math.floor(bot.x), Math.floor(bot.y));
  if (start < 0) return;
  seen[start] = reached;
  queue.push(start);
  // A for-of over an array also visits the items pushed while looping.
  for (const at of queue) {
    const x = left + (at % SQUARE);
    const y = top + Math.floor(at / SQUARE);
    for (const step of STEPS) {
      const next = slot(x + step.x, y + step.y);
      if (next < 0 || seen[next] === reached || isBlocked(state.blocked, x + step.x, y + step.y)) {
        continue;
      }
      seen[next] = reached;
      queue.push(next);
    }
  }
}

/** The place of a tile in the square of the last flood, or -1 outside it. */
function slot(x: number, y: number): number {
  const column = x - left;
  const row = y - top;
  if (column < 0 || row < 0 || column >= SQUARE || row >= SQUARE) return -1;
  return row * SQUARE + column;
}

/** Whether the flood reached a tile whose middle is within reach of the target. */
function isReachable(target: Unit | Building): boolean {
  return queue.some((at) => {
    probe.x = left + (at % SQUARE) + 0.5;
    probe.y = top + Math.floor(at / SQUARE) + 0.5;
    return distanceTo(probe, target) <= reach;
  });
}
