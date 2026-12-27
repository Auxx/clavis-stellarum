import { type Building, middleOf } from '../buildings/building';
import { findStanding, fightOnTheWay, goForTarget, goTo } from '../combat/fight-on-the-way';
import type { MissionState } from '../mission';
import { isUnit, type Point, settle, type Unit } from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { markerOf, type Raid } from './raids';

/** How near a raider has to get to the route marker to have passed it, in tiles. */
const MARKER_REACH = 2;

/**
 * Moves the raiders of every active raid: along the route past its marker, then to the target
 * (AC-MIS-002.3, 002.4). A raider that has an enemy in range on the way attacks it first and
 * then goes on, but never stops for a wall (AC-BLD-006.6). Run it after `attack`. A raid whose
 * target is gone takes the nearest one, if there is any, which `nearestTargetOf` tells.
 */
export function marchRaids(
  state: MissionState,
  nearestTargetOf: (raid: Raid) => number | null,
): void {
  const index = indexUnits(state);
  for (const raid of state.raids.active) {
    raid.unitIds = raid.unitIds.filter((id) => (index.byId.get(id)?.health ?? 0) > 0);
    raid.passed = raid.passed.filter((id) => raid.unitIds.includes(id));
    if (!findStanding(state, index, raid.targetId)) {
      raid.targetId = nearestTargetOf(raid);
      const next = findStanding(state, index, raid.targetId);
      // The one after that is the nearest to this one (AC-WAR-003.6).
      if (raid.entry && raid.entry.lastTargets.length > 0 && next) {
        raid.entry.at = isUnit(next) ? { x: next.x, y: next.y } : middleOf(next);
      }
    }
    const marker = markerOf(state, raid.route);
    for (const id of raid.unitIds) {
      march(state, index, raid, index.byId.get(id) as Unit, marker);
    }
  }
}

/**
 * Whether a raider stops for an enemy. Never for a wall, which it walks round. A tank still
 * fires at one in passing, and a raider that stands with nothing else in range does too,
 * because `attack` chooses a target without asking this (AC-BLD-006.6).
 */
function isNotWall(enemy: Unit | Building): boolean {
  return isUnit(enemy) || enemy.type !== 'wall';
}

function march(
  state: MissionState,
  index: UnitIndex,
  raid: Raid,
  raider: Unit,
  marker: Point | undefined,
): void {
  if (fightOnTheWay(state, index, raider, isNotWall)) return;
  const target = findStanding(state, index, raid.targetId);
  if (!target) {
    if (raider.order) settle(raider);
    return;
  }
  if (marker && !raid.passed.includes(raider.id)) {
    if (Math.hypot(raider.x - marker.x, raider.y - marker.y) > MARKER_REACH) {
      goTo(state, raider, marker);
      return;
    }
    raid.passed.push(raider.id);
  }
  goForTarget(state, raider, target);
}
