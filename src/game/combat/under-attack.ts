import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';

/** The units whose owner is told when they are attacked (AC-UNT-006.3). */
export const ALERTING_UNIT_TYPES: readonly UnitType[] = ['harvester', 'mobileCamp'];

/**
 * Call for every shot that damages a unit. Records an "under attack" event for a unit
 * that alerts, unless it had one a short while ago.
 */
export function reportDamage(state: MissionState, unit: Unit): void {
  if (!ALERTING_UNIT_TYPES.includes(unit.type) || state.tick < unit.nextAlertTick) return;
  unit.nextAlertTick = state.tick + secondsToTicks(VALUES.alerts.underAttackInterval);
  const { id, type, faction, x, y } = unit;
  state.events.push({ type: 'underAttack', kind: 'unit', id, unitType: type, faction, x, y });
}
