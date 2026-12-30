import { damageFactorOf } from '../bonuses';
import { helpingTowers, towerDamageFactor } from '../buildings/broadcast-tower';
import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import { hasGivenUp } from '../enemy/gave-up';
import type { MissionState } from '../mission';
import { isDeploying } from '../units/mech';
import { turnTowards } from '../units/movement';
import { orderMove } from '../units/order-move';
import {
  type AttackOrder,
  type Chase,
  isUnderway,
  isUnit,
  type Point,
  settle,
  startTravel,
  stopHere,
  type Unit,
} from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { TURN_RATE } from '../units/unit-sizes';
import type { WeaponType } from '../values';
import { canSee, isPlaceInSight } from '../vision';
import { canTarget, chooseTarget, distanceTo, isInReach } from './choose-target';
import { damageBuilding, fireAt } from './damage';
import { fireShell } from './shells';
import { type ShieldCover, shieldCoverOf } from './shields';
import { aimTurrets, fireTurret } from './turrets';
import { reportBuildingDamage, reportDamage } from './under-attack';
import {
  endBurst,
  hasTurret,
  isInBurst,
  rangeOf,
  reload,
  shellOf,
  shortestRangeOf,
  weaponOf,
} from './weapons';

/** How far a chased target may get from where the chase heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How long an attacker that could get no nearer waits before it tries again. What stopped
 * it may have been other units, or a path that was never searched.
 */
const RETRY_TICKS = secondsToTicks(5);

// Scratch space, not mission state: who fires at whom in this tick.
const shooters: Unit[] = [];
const targets: (Unit | Building)[] = [];

/** The unit or building with the id, if it is there. */
export function findTarget(
  state: MissionState,
  index: UnitIndex,
  id: number,
): Unit | Building | undefined {
  return index.byId.get(id) ?? state.buildings.find((building) => building.id === id);
}

/** Where a shot at a target lands, and where a unit that chases it heads: a building's middle. */
function pointOf(target: Unit | Building): Point {
  return isUnit(target) ? target : middleOf(target);
}

/** Orders a unit with a weapon to attack, in place of what it did before. A deployed mech ignores it. */
export function orderAttack(state: MissionState, unit: Unit, target: Unit | Building): void {
  const weapon = weaponOf(unit);
  if (weapon === null || unit.deployed) return;
  pursue(state, unit, giveAttackOrder(unit, target.id, null), target, weapon);
}

/**
 * The same for a building that is only remembered, which may be gone already. The unit
 * goes to where it stood.
 */
export function orderAttackRemembered(
  state: MissionState,
  unit: Unit,
  targetId: number,
  { type, x, y }: Pick<Building, 'type' | 'x' | 'y'>,
): void {
  if (weaponOf(unit) === null || unit.deployed) return;
  const order = giveAttackOrder(unit, targetId, { type, x, y });
  if (waitsToSee(state, unit, { type, x, y })) return;
  headFor(state, unit, order, middleOf({ type, x, y }), true);
}

function giveAttackOrder(
  unit: Unit,
  targetId: number,
  remembered: AttackOrder['remembered'],
): AttackOrder {
  const order: AttackOrder = { type: 'attack', targetId, remembered, chase: null };
  unit.order = order;
  stopHere(unit);
  return order;
}

/**
 * Has units chase what they were ordered to attack, and units and gun turrets fire at
 * enemies in range. Must run after movement.
 */
export function attack(state: MissionState): void {
  const index = indexUnits(state);
  moveToWhereGone(state, index);
  shooters.length = 0;
  targets.length = 0;
  // Everyone chooses before anyone fires, so that all who were alive at the start of the
  // tick get to fire, and the order of the units in the state never decides a fight. Only
  // where a shield is used up does it say which of the tick's hits get through (D-59.9).
  const turretShots = aimTurrets(state, index);
  for (const unit of state.units) {
    const target = unit.health > 0 ? aim(state, index, unit) : undefined;
    unit.targetId = target?.id ?? null;
    if (!target) {
      const weapon = weaponOf(unit);
      if (weapon !== null) endBurst(unit, weapon, state.tick);
      continue;
    }
    face(unit, pointOf(target));
    shooters.push(unit);
    targets.push(target);
  }
  // Before anyone fires too, and only once, because every shot asks.
  const towers = shooters.length > 0 ? helpingTowers(state) : [];
  const cover = shooters.length > 0 || turretShots.length > 0 ? shieldCoverOf(state) : null;
  for (let i = 0; i < shooters.length; i++) {
    const shooter = shooters[i] as Unit;
    // For shells and shots, at units and buildings alike.
    const factor = towerDamageFactor(towers, shooter) * damageFactorOf(shooter);
    shoot(state, shooter, targets[i] as Unit | Building, factor, cover);
  }
  for (const shot of turretShots) fireTurret(state, shot, cover);
}

/**
 * Turns attacks on buildings that their faction now sees are gone into moves to where they
 * stood (D-27.4). All who lost the same building move in one order, which keeps them side
 * by side and searches the map only once. Artillery that has the place in range stays there.
 */
function moveToWhereGone(state: MissionState, index: UnitIndex): void {
  let lost: Map<string, Point & { unitIds: number[] }> | undefined;
  for (const unit of state.units) {
    const { order } = unit;
    if (unit.health <= 0 || order?.type !== 'attack' || !order.remembered) continue;
    if (!isPlaceInSight(state, unit.faction, order.remembered)) continue;
    if (findTarget(state, index, order.targetId)) continue;
    if (waitsToSee(state, unit, order.remembered)) {
      settle(unit);
      continue;
    }
    lost ??= new Map();
    const key = `${unit.faction} ${order.targetId}`;
    const group = lost.get(key);
    if (group) group.unitIds.push(unit.id);
    else lost.set(key, { ...middleOf(order.remembered), unitIds: [unit.id] });
  }
  lost?.forEach(({ unitIds, x, y }) => orderMove(state, unitIds, x, y));
}

/** The enemy in range that a unit fires at now, if any. */
function aim(state: MissionState, index: UnitIndex, unit: Unit): Unit | Building | undefined {
  const weapon = weaponOf(unit);
  // A mech can't fire while it deploys (AC-UNT-011.4).
  if (weapon === null || isDeploying(unit, state.tick) || hasGivenUp(state, unit.faction)) {
    return undefined;
  }
  const { order } = unit;
  if (order?.type === 'attack') {
    const target = findTarget(state, index, order.targetId);
    if (target && target.health > 0 && canSee(state, unit.faction, target)) {
      order.remembered = null;
      const reach = pursue(state, unit, order, target, weapon);
      if (reach === 'inReach') return target;
      // It says so by firing at nobody (AC-UNT-012.3).
      if (reach === 'tooNear') return undefined;
    } else {
      pursueRemembered(state, unit, order);
    }
  }
  // Whoever has no turret has to stop to fire (AC-UNT-004.3).
  if (isUnderway(unit) && !hasTurret(unit)) return undefined;
  // It stays with its target until the weapon is loaded again, or to the end of a burst, and
  // then chooses anew.
  const current = unit.targetId === null ? undefined : findTarget(state, index, unit.targetId);
  if (current && (unit.nextShotTick > state.tick || isInBurst(unit))) {
    if (canTarget(state, unit, current) && isInReach(state, unit, current, weapon)) return current;
  }
  return chooseTarget(state, index, unit, weapon);
}

/**
 * Stops an attacker that has its target in range, and sends one that doesn't after it. One whose target
 * is nearer than its weapon can fire stays where it is and doesn't back off (AC-UNT-012.3). Says
 * where the target is.
 */
function pursue(
  state: MissionState,
  unit: Unit,
  order: AttackOrder,
  target: Unit | Building,
  weapon: WeaponType,
): 'inReach' | 'tooNear' | 'tooFar' {
  const { travel } = unit;
  const distance = distanceTo(unit, target);
  if (distance <= rangeOf(state, weapon)) {
    const isTooNear = distance < shortestRangeOf(weapon);
    order.chase = null;
    // A unit on its way back after making way goes on, unless that leads out of range.
    if (travel && !(travel.returning && (isTooNear || isInReach(state, unit.hold, target, weapon))))
      stopHere(unit);
    return isTooNear ? 'tooNear' : 'inReach';
  }
  const { chase } = order;
  const moved = !chase || !isWithin(chase, target, REAIM);
  headFor(state, unit, order, pointOf(target), moved);
  return 'tooFar';
}

/**
 * Sends an attacker on to where its target building stood, or drops the order if there is
 * nothing to go to: a unit is not remembered, and neither is a building that is seen to be
 * gone or destroyed. It doesn't fire on the way, however far its weapon reaches. Artillery
 * that has the place in range waits there for somebody to see it.
 */
function pursueRemembered(state: MissionState, unit: Unit, order: AttackOrder): void {
  const known =
    order.remembered ??
    state.vision[unit.faction].remembered.find(({ id }) => id === order.targetId);
  if (!known || isPlaceInSight(state, unit.faction, known)) {
    settle(unit);
    return;
  }
  order.remembered ??= { type: known.type, x: known.x, y: known.y };
  if (waitsToSee(state, unit, order.remembered)) {
    order.chase = null;
    if (unit.travel && !unit.travel.returning) stopHere(unit);
    return;
  }
  headFor(state, unit, order, middleOf(order.remembered), !order.chase);
}

/**
 * Whether a unit has the place of a building that nobody sees now in range, and stays there rather than going
 * on: only one whose weapon reaches farther than it sees, which would otherwise drive up to it
 * (D-54.2).
 */
function waitsToSee(
  state: MissionState,
  unit: Unit,
  place: Pick<Building, 'type' | 'x' | 'y'>,
): boolean {
  const weapon = weaponOf(unit);
  if (weapon === null || !shellOf(weapon)) return false;
  return distanceToBuilding(place, unit) <= rangeOf(state, weapon);
}

/**
 * Starts or goes on with the way of an attacker, or of a repair bot, to a point, and has it
 * wait and try again where it can get no nearer. `moved` says whether the target has got away
 * from where the chase heads, or there is no chase yet.
 */
export function headFor(
  state: MissionState,
  unit: Unit,
  order: { chase: Chase | null },
  point: Point,
  moved: boolean,
): void {
  const { travel } = unit;
  const { chase } = order;
  if (travel && !travel.returning) {
    if (!moved) return;
    // The unit follows its old path until the new one has been searched.
    travel.x = point.x;
    travel.y = point.y;
    travel.pathVersion = -1;
  } else {
    if (chase && !moved && chase.version === state.blocked.version) {
      // It got as near as it could to where the target still is. While it has another
      // enemy unit to fire at, that goes before trying again, and may be what is in the
      // way. A building doesn't, because it would keep the unit from its order for long.
      const { targetId } = unit;
      if (targetId === null || state.buildings.some(({ id }) => id === targetId)) {
        chase.waitedTicks++;
      }
      if (chase.waitedTicks < RETRY_TICKS) return;
    }
    startTravel(unit, point.x, point.y);
  }
  order.chase = { x: point.x, y: point.y, version: state.blocked.version, waitedTicks: 0 };
}

/** Whether a point is within a distance of a unit, or of the nearest edge of a building. */
export function isWithin(from: Point, to: Unit | Building, distance: number): boolean {
  return distanceTo(from, to) <= distance;
}

/** Turns a unit's turret, or a standing unit without one, towards its target. */
function face(unit: Unit, target: Point): void {
  const direction = Math.atan2(target.y - unit.y, target.x - unit.x);
  const turn = TURN_RATE[unit.type] / TICK_RATE;
  if (hasTurret(unit)) {
    unit.turretAngle = turnTowards(unit.turretAngle, direction, turn);
  } else if (!unit.travel) {
    unit.hullAngle = turnTowards(unit.hullAngle, direction, turn);
    unit.turretAngle = unit.hullAngle;
  }
}

/**
 * Fires if the weapon is loaded, with the damage multiplied by a factor, and records the shot for
 * the interface.
 */
function shoot(
  state: MissionState,
  shooter: Unit,
  target: Unit | Building,
  factor: number,
  cover: ShieldCover | null,
): void {
  const weapon = weaponOf(shooter);
  if (weapon === null) return;
  const shell = shellOf(weapon);
  if (shell) {
    if (state.tick < shooter.nextShotTick || target.faction === shooter.faction) return;
    fireShell(state, shooter, weapon, shell, target.id, pointOf(target), factor);
    reload(shooter, weapon, state.tick);
  } else if (isUnit(target)) {
    if (!fireAt(state, shooter, target, factor, cover)) return;
  } else {
    if (state.tick < shooter.nextShotTick || target.faction === shooter.faction) return;
    damageBuilding(state, weapon, shooter.faction, target, factor);
    reload(shooter, weapon, state.tick);
  }
  if (shooter.living) shooter.living.foughtTick = state.tick;
  const { x, y } = pointOf(target);
  state.events.push({
    type: 'fired',
    weapon,
    faction: shooter.faction,
    shooterId: shooter.id,
    targetId: target.id,
    fromX: shooter.x,
    fromY: shooter.y,
    toX: x,
    toY: y,
  });
  // A shell does its damage when it lands.
  if (shell) return;
  if (isUnit(target)) reportDamage(state, target);
  else reportBuildingDamage(state, target);
}
