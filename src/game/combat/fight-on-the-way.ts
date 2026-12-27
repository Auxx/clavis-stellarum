import { type Building, middleOf } from '../buildings/building';
import { TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { isUnit, type Point, startTravel, type Unit } from '../units/unit';
import type { UnitIndex } from '../units/unit-index';
import { findTarget, isWithin, orderAttack } from './attack';
import { canTarget, chooseTarget } from './choose-target';
import { rangeOf, weaponOf } from './weapons';

/**
 * How raiders and packs go somewhere: they fight what they meet and then go on. Only for them,
 * because attack-move is not a player order.
 */

/** How far a target may get from where a unit heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How often a unit that has no way yet sets out again. A place may be out of reach, and a
 * search for a path every tick would keep other units waiting. Staggered by id.
 */
const RETRY_TICKS = TICK_RATE;

/** The unit or building with the id, if it is there and still stands. */
export function findStanding(
  state: MissionState,
  index: UnitIndex,
  id: number | null,
): Unit | Building | undefined {
  const target = id === null ? undefined : findTarget(state, index, id);
  return target && target.health > 0 ? target : undefined;
}

/**
 * Has a unit attack an enemy that it has in range, and says whether it has one. It stays with
 * a unit until that is gone or out of range, but leaves a building for a unit. `minds` says
 * which enemies it stops for. The index must be up to date.
 */
export function fightOnTheWay(
  state: MissionState,
  index: UnitIndex,
  unit: Unit,
  minds: (enemy: Unit | Building) => boolean = () => true,
): boolean {
  const weapon = weaponOf(unit);
  if (weapon === null) return false;
  const { order } = unit;
  const attacked = order?.type === 'attack' ? findTarget(state, index, order.targetId) : undefined;
  const isFiring =
    attacked !== undefined &&
    canTarget(state, unit, attacked) &&
    isWithin(unit, attacked, rangeOf(state, weapon)) &&
    minds(attacked);
  if (isFiring && isUnit(attacked)) return true;
  // Also while it is after a target it isn't in range of yet, or it would walk past them.
  const met = chooseTarget(state, index, unit, weapon);
  if (!met || !minds(met) || (isFiring && !isUnit(met))) return isFiring;
  orderAttack(state, unit, met);
  return true;
}

/**
 * Sends a unit to attack a target, or to where it is while the unit's side can't see it. An
 * attack order on a unit would end at once then (AC-UNT-004.1), and so would one on a
 * building that the side has never seen.
 */
export function goForTarget(state: MissionState, unit: Unit, target: Unit | Building): void {
  const { order } = unit;
  if (!canTarget(state, unit, target)) {
    goTo(state, unit, isUnit(target) ? target : middleOf(target));
  } else if (order?.type !== 'attack' || order.targetId !== target.id) {
    orderAttack(state, unit, target);
  }
}

/**
 * Sends a unit to a place, unless it is already going there. One that stopped short of it
 * tries again once a second; one that breaks off an attack goes at once. A deployed mech stays.
 */
export function goTo(state: MissionState, unit: Unit, point: Point): void {
  const { travel, order } = unit;
  if (unit.deployed) return;
  if (travel && order?.type === 'move') {
    if (Math.hypot(travel.x - point.x, travel.y - point.y) <= REAIM) return;
  } else if (order?.type !== 'attack' && (state.tick + unit.id) % RETRY_TICKS !== 0) {
    return;
  }
  unit.order = { type: 'move', x: point.x, y: point.y };
  startTravel(unit, point.x, point.y);
}
