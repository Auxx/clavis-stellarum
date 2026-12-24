import { findStanding, fightOnTheWay, goForTarget, goTo } from '../combat/fight-on-the-way';
import type { MissionState } from '../mission';
import { type Point, settle, type Unit } from '../units/unit';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { markerOf, type Raid } from './raids';

/** How near a raider has to get to the route marker to have passed it, in tiles. */
const MARKER_REACH = 2;

/**
 * Moves the raiders of every active raid: along the route past its marker, then to the target
 * (AC-MIS-002.3, 002.4). A raider that has an enemy in range on the way attacks it first and
 * then goes on. Run it after `attack`. A raid whose target is gone takes the nearest one, if
 * there is any.
 */
export function marchRaids(state: MissionState, nearestTargetId: number | null): void {
  const index = indexUnits(state);
  for (const raid of state.raids.active) {
    raid.unitIds = raid.unitIds.filter((id) => (index.byId.get(id)?.health ?? 0) > 0);
    raid.passed = raid.passed.filter((id) => raid.unitIds.includes(id));
    if (!findStanding(state, index, raid.targetId)) raid.targetId = nearestTargetId;
    const marker = markerOf(state, raid.route);
    for (const id of raid.unitIds) {
      march(state, index, raid, index.byId.get(id) as Unit, marker);
    }
  }
}

function march(
  state: MissionState,
  index: UnitIndex,
  raid: Raid,
  raider: Unit,
  marker: Point | undefined,
): void {
  if (fightOnTheWay(state, index, raider)) return;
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
