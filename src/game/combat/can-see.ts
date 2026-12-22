import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';

/**
 * Whether a faction can see a unit. Until there is vision (#36, which replaces this),
 * every unit is in sight.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canSee(state: MissionState, faction: Faction, unit: Unit): boolean {
  return true;
}
