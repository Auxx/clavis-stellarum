import { findTarget, isWithin, orderAttack } from '../combat/attack';
import { canTarget, chooseTarget } from '../combat/choose-target';
import { rangeOf, weaponOf } from '../combat/weapons';
import { TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { isUnit, type Point, settle, startTravel, type Unit } from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { middleOf } from '../buildings/building';
import { markerOf, type Raid } from './raids';

/** How near a raider has to get to the route marker to have passed it, in tiles. */
const MARKER_REACH = 2;

/** How far a target may get from where a raider heads before it heads anew, in tiles. */
const REAIM = 1;

/**
 * How often a raider that has no way yet sets out again. A place may be out of reach, and a
 * search for a path every tick would keep other units waiting. Staggered by id.
 */
const RETRY_TICKS = TICK_RATE;

/**
 * Moves the raiders of every active raid: along the route past its marker, then to the target
 * (AC-MIS-002.3, 002.4). A raider that has an enemy in range on the way attacks it first and
 * then goes on; this is for raids only, because attack-move is not a player order. Run it
 * after `attack`. A raid whose target is gone takes the nearest one, if there is any.
 */
export function marchRaids(state: MissionState, nearestTargetId: number | null): void {
  const index = indexUnits(state);
  for (const raid of state.raids.active) {
    raid.unitIds = raid.unitIds.filter((id) => (index.byId.get(id)?.health ?? 0) > 0);
    raid.passed = raid.passed.filter((id) => raid.unitIds.includes(id));
    if (!isTargetAlive(state, index, raid)) raid.targetId = nearestTargetId;
    const marker = markerOf(state, raid.route);
    for (const id of raid.unitIds) {
      march(state, index, raid, index.byId.get(id) as Unit, marker);
    }
  }
}

function isTargetAlive(state: MissionState, index: UnitIndex, { targetId }: Raid): boolean {
  if (targetId === null) return false;
  const target = findTarget(state, index, targetId);
  return target !== undefined && target.health > 0;
}

function march(
  state: MissionState,
  index: UnitIndex,
  raid: Raid,
  raider: Unit,
  marker: Point | undefined,
): void {
  const weapon = weaponOf(raider.type);
  if (weapon === null) return;
  const { order } = raider;
  const attacked = order?.type === 'attack' ? findTarget(state, index, order.targetId) : undefined;
  const isFiring =
    attacked !== undefined &&
    canTarget(state, raider, attacked) &&
    isWithin(raider, attacked, rangeOf(state, weapon));
  // It stays with a unit until that is gone, but leaves a building for a unit in range.
  if (isFiring && isUnit(attacked)) return;
  // Also while it is after a target it isn't in range of yet, or it would walk past them.
  const met = chooseTarget(state, index, raider, weapon);
  if (met && (!isFiring || isUnit(met))) orderAttack(state, raider, met);
  if (met || isFiring) return;
  const target = raid.targetId === null ? undefined : findTarget(state, index, raid.targetId);
  if (!target) {
    if (order) settle(raider);
    return;
  }
  if (marker && !raid.passed.includes(raider.id)) {
    if (Math.hypot(raider.x - marker.x, raider.y - marker.y) > MARKER_REACH) {
      goTo(state, raider, marker);
      return;
    }
    raid.passed.push(raider.id);
  }
  // Red marches to what it can't see. An attack order on a unit would end at once
  // (AC-UNT-004.1), and so would one on a building that red has never seen.
  if (!canTarget(state, raider, target)) {
    goTo(state, raider, isUnit(target) ? target : middleOf(target));
  } else if (order?.type !== 'attack' || order.targetId !== target.id) {
    orderAttack(state, raider, target);
  }
}

/**
 * Sends a raider to a place, unless it is already going there. One that stopped short of it
 * tries again once a second; one that breaks off an attack goes at once.
 */
function goTo(state: MissionState, raider: Unit, point: Point): void {
  const { travel, order } = raider;
  if (travel && order?.type === 'move') {
    if (Math.hypot(travel.x - point.x, travel.y - point.y) <= REAIM) return;
  } else if (order?.type !== 'attack' && (state.tick + raider.id) % RETRY_TICKS !== 0) {
    return;
  }
  raider.order = { type: 'move', x: point.x, y: point.y };
  startTravel(raider, point.x, point.y);
}
