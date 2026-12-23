import type { MissionState } from '../mission';
import { settle } from '../units/unit';

/**
 * Removes the units at zero health and records an event for each (AC-UNT-006.1).
 * Those aiming at one of them drop their attack. Must run at the end of the tick,
 * after all its shots.
 */
export function removeDestroyedUnits(state: MissionState): void {
  if (state.units.every(({ health }) => health > 0)) return;
  const removed = new Set<number>();
  state.units = state.units.filter(({ id, type, faction, health, x, y }) => {
    if (health > 0) return true;
    removed.add(id);
    state.events.push({ type: 'destroyed', kind: 'unit', id, unitType: type, faction, x, y });
    return false;
  });
  dropTargets(state, removed);
}

/**
 * Has units stop aiming at units or buildings that are gone, and drop orders to attack them.
 * An order on a building that is out of sight stands, because its faction didn't see the
 * end (D-27.4).
 */
export function dropTargets(state: MissionState, removed: ReadonlySet<number>): void {
  for (const unit of state.units) {
    const { order } = unit;
    if (order?.type === 'attack' && !order.remembered && removed.has(order.targetId)) settle(unit);
    if (unit.targetId !== null && removed.has(unit.targetId)) unit.targetId = null;
  }
}
