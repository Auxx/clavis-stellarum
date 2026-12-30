import { type Building, healthLeft } from '../../game/buildings/building';
import type { FuelBalance } from '../../game/economy/fuel';
import { type Faction, FACTIONS } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { RememberedBuilding } from '../../game/vision';

/**
 * A building to draw: as it stands, or an enemy's as the player last saw it. With the fog
 * hidden, every building is drawn as it stands.
 */
export type ShownBuilding = Building | RememberedBuilding;

/**
 * Puts the buildings to draw in a list, in place of what was in it. Those of enemies come
 * only from what the player remembers, which is up to date for those in sight
 * (AC-MAP-003.3), unless the fog is hidden: then all that stand on the map are listed, and
 * none that are only remembered (AC-APP-006.4). The buildings of each faction go in a list of
 * their own too, for its fuel.
 */
export function collectShownBuildings(
  state: MissionState,
  player: Faction,
  out: ShownBuilding[],
  byFaction: Record<Faction, Building[]>,
  fogHidden = false,
): void {
  out.length = 0;
  for (const faction of FACTIONS) byFaction[faction].length = 0;
  for (const building of state.buildings) {
    byFaction[building.faction].push(building);
    if (fogHidden || building.faction === player) out.push(building);
  }
  if (fogHidden) return;
  for (const building of state.vision[player].remembered) out.push(building);
}

/**
 * The fuel that decides how a building looks: what its faction has now, or what an enemy had
 * when the player last saw it.
 */
export function shownFuel(building: ShownBuilding, now: FuelBalance): FuelBalance {
  return 'fuel' in building ? building.fuel : now;
}

/** The share of its health that a building shows: what is left now, or was when the player last saw it. */
export function shownHealthLeft(state: MissionState, building: ShownBuilding): number {
  return 'healthLeft' in building ? building.healthLeft : healthLeft(state, building);
}
