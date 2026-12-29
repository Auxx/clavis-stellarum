import type { Building } from '../buildings/building';
import { TICK_RATE } from '../clock';
import type { MapData } from '../map/map-data';
import type { MissionState } from '../mission';
import { VALUES } from '../values';

/** Rounding must not leave a trace of fuel that takes another tick. */
const CRUMB = 1e-6;

/** Whether a building is a fuel rig that drains the deposit now: a finished one, while there is fuel left. */
export function isDraining(
  { fuelLeft }: Pick<MapData, 'fuelLeft'>,
  { type, finished, health }: Pick<Building, 'type' | 'finished' | 'health'>,
): boolean {
  return type === 'fuelRig' && finished && health > 0 && fuelLeft !== null && fuelLeft > 0;
}

/**
 * Lets each finished fuel rig, whoever's it is, drain the deposit at a steady rate, which neither a flare nor
 * a lack of fuel changes (AC-BLD-010.3). Must run after the shots and before what is gone is removed, so
 * that one destroyed by a shot in this tick drains nothing.
 */
export function drainDeposit(state: MissionState): void {
  const { map } = state;
  if (!map.fuelLeft) return;
  let rigs = 0;
  for (const building of state.buildings) if (isDraining(map, building)) rigs++;
  const left = map.fuelLeft - (rigs * VALUES.fuelDeposit.drainPerSecond) / TICK_RATE;
  map.fuelLeft = left > CRUMB ? left : 0;
}

/** How much of the deposit is drained, in whole percent. 100 only once it is empty (AC-WAR-007.4). */
export function drainedPercent({ fuelLeft }: Pick<MapData, 'fuelLeft'>): number {
  if (!fuelLeft) return fuelLeft === 0 ? 100 : 0;
  // Rounded a little up first, so that 50% isn't 49 for a crumb.
  return Math.min(Math.floor((1 - fuelLeft / VALUES.fuelDeposit.fuel) * 100 + CRUMB), 99);
}
