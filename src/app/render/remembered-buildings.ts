import type { Building } from '../../game/buildings/building';
import type { FuelBalance } from '../../game/economy/fuel';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { RememberedBuilding } from '../../game/vision';

/** A building to draw: one of the player's, or an enemy's as the player last saw it. */
export type ShownBuilding = Building | RememberedBuilding;

/**
 * Puts the buildings that the player knows in a list, in place of what was in it. Those of
 * enemies come only from what the player remembers, which is up to date for those in sight
 * (AC-MAP-003.3). The player's own go in a second list too.
 */
export function collectShownBuildings(
  state: MissionState,
  player: Faction,
  out: ShownBuilding[],
  own: Building[],
): void {
  out.length = 0;
  own.length = 0;
  for (const building of state.buildings) {
    if (building.faction !== player) continue;
    out.push(building);
    own.push(building);
  }
  for (const building of state.vision[player].remembered) out.push(building);
}

/** The fuel that decides how a building looks: the player's own, or what an enemy had then. */
export function shownFuel(building: ShownBuilding, own: FuelBalance): FuelBalance {
  return 'fuel' in building ? building.fuel : own;
}
