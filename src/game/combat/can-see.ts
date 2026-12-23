import type { Building } from '../buildings/building';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';

/**
 * Whether a faction can see a unit or building. Until there is vision (#36, which replaces this),
 * everything is in sight.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canSee(state: MissionState, faction: Faction, unit: Unit | Building): boolean {
  return true;
}
