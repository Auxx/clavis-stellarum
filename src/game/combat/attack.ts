import { type Building, distanceToBuilding, middleOf } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { turnTowards } from '../units/movement';
import {
  type AttackOrder,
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
import { VALUES, type WeaponType } from '../values';
import { canSee } from '../vision';
import { canTarget, chooseTarget } from './choose-target';
import { damageBuilding, fireAt } from './damage';
import { aimTurrets, fireTurret } from './turrets';
import { reportBuildingDamage, reportDamage } from './under-attack';
import { ticksBetweenShots, weaponOf } from './weapons';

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

/** Orders a unit with a weapon to attack, in place of what it did before. */
export function orderAttack(state: MissionState, unit: Unit, target: Unit | Building): void {
  const weapon = weaponOf(unit.type);
  if (weapon === null) return;
  const order: AttackOrder = { type: 'attack', targetId: target.id, chase: null };
  unit.order = order;
  stopHere(unit);
  pursue(state, unit, order, target, weapon);
}

/**
 * Has units chase what they were ordered to attack, and units and gun turrets fire at
 * enemies in range. Must run after movement.
 */
export function attack(state: MissionState): void {
  const index = indexUnits(state);
  shooters.length = 0;
  targets.length = 0;
  // Everyone chooses before anyone fires, so that all who were alive at the start of the
  // tick get to fire, and the order of the units in the state never decides a fight.
  const turretShots = aimTurrets(state, index);
  for (const unit of state.units) {
    const target = unit.health > 0 ? aim(state, index, unit) : undefined;
    unit.targetId = target?.id ?? null;
    if (!target) continue;
    face(unit, pointOf(target));
    shooters.push(unit);
    targets.push(target);
  }
  for (let i = 0; i < shooters.length; i++) {
    shoot(state, shooters[i] as Unit, targets[i] as Unit | Building);
  }
  for (const shot of turretShots) fireTurret(state, shot);
}

/** The enemy in range that a unit fires at now, if any. */
function aim(state: MissionState, index: UnitIndex, unit: Unit): Unit | Building | undefined {
  const weapon = weaponOf(unit.type);
  if (weapon === null) return undefined;
  const { order } = unit;
  if (order?.type === 'attack') {
    const target = findTarget(state, index, order.targetId);
    if (!target || target.health <= 0 || !canSee(state, unit.faction, target)) settle(unit);
    else if (pursue(state, unit, order, target, weapon)) return target;
  }
  // Infantry have to stop to fire (AC-UNT-004.3).
  if (isUnderway(unit) && !firesOnTheMove(unit)) return undefined;
  // It stays with its target until the weapon is loaded again, and then chooses anew.
  const current = unit.targetId === null ? undefined : findTarget(state, index, unit.targetId);
  if (current && unit.nextShotTick > state.tick) {
    const { range } = VALUES.weapons[weapon];
    if (canTarget(state, unit, current) && isWithin(unit, current, range)) return current;
  }
  return chooseTarget(state, index, unit, weapon);
}

/**
 * Stops an attacker that has its target in range, and sends one that doesn't after it.
 * Says whether the target is in range.
 */
function pursue(
  state: MissionState,
  unit: Unit,
  order: AttackOrder,
  target: Unit | Building,
  weapon: WeaponType,
): boolean {
  const { range } = VALUES.weapons[weapon];
  const { travel } = unit;
  if (isWithin(unit, target, range)) {
    order.chase = null;
    // A unit on its way back after making way goes on, unless that leads out of range.
    if (travel && (!travel.returning || !isWithin(unit.hold, target, range))) stopHere(unit);
    return true;
  }
  const { chase } = order;
  const point = pointOf(target);
  const moved = !chase || !isWithin(chase, target, REAIM);
  if (travel && !travel.returning) {
    if (!moved) return false;
    // The unit follows its old path until the new one has been searched.
    travel.x = point.x;
    travel.y = point.y;
    travel.pathVersion = -1;
  } else {
    if (!moved && chase.version === state.blocked.version) {
      // It got as near as it could to where the target still is. While it has another
      // enemy unit to fire at, that goes before trying again, and may be what is in the
      // way. A building doesn't, because it would keep the unit from its order for long.
      const { targetId } = unit;
      if (targetId === null || state.buildings.some(({ id }) => id === targetId)) {
        chase.waitedTicks++;
      }
      if (chase.waitedTicks < RETRY_TICKS) return false;
    }
    startTravel(unit, point.x, point.y);
  }
  order.chase = { x: point.x, y: point.y, version: state.blocked.version, waitedTicks: 0 };
  return false;
}

/** Whether a point is within a distance of a unit, or of the nearest edge of a building. */
export function isWithin(from: Point, to: Unit | Building, distance: number): boolean {
  if (!isUnit(to)) return distanceToBuilding(to, from) <= distance;
  return (from.x - to.x) ** 2 + (from.y - to.y) ** 2 <= distance * distance;
}

/** Whether a unit can fire while it moves, because its weapon is on a turret. */
function firesOnTheMove(unit: Unit): boolean {
  return unit.type === 'mainTank';
}

/** Turns a tank's turret, or a standing unit without one, towards its target. */
function face(unit: Unit, target: Point): void {
  const direction = Math.atan2(target.y - unit.y, target.x - unit.x);
  const turn = TURN_RATE[unit.type] / TICK_RATE;
  if (firesOnTheMove(unit)) {
    unit.turretAngle = turnTowards(unit.turretAngle, direction, turn);
  } else if (!unit.travel) {
    unit.hullAngle = turnTowards(unit.hullAngle, direction, turn);
    unit.turretAngle = unit.hullAngle;
  }
}

/** Fires if the weapon is loaded, and records the shot for the interface. */
function shoot(state: MissionState, shooter: Unit, target: Unit | Building): void {
  const weapon = weaponOf(shooter.type);
  if (weapon === null) return;
  if (isUnit(target)) {
    if (!fireAt(state.tick, shooter, target)) return;
  } else {
    if (state.tick < shooter.nextShotTick || target.faction === shooter.faction) return;
    damageBuilding(weapon, shooter.faction, target);
    shooter.nextShotTick = state.tick + ticksBetweenShots(weapon);
  }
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
  if (isUnit(target)) reportDamage(state, target);
  else reportBuildingDamage(state, target);
}
