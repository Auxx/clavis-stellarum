import { factionFuel, turretsActive } from '../economy/fuel';
import type { Faction, Side } from '../faction';
import type { MissionState } from '../mission';
import type { BuildingType } from '../values';
import type { Building } from './building';

/** The faction whose living units its clinics help. One that is hijacked helps nobody (AC-BLD-009.4). */
const HELPED: Faction = 'green';

/** Whether a building is of a kind and side that helps the units near it, if it has the fuel. */
export function helpsLiving({ type, faction }: { type: BuildingType; faction: Side }): boolean {
  return type === 'geneClinic' && faction === HELPED;
}

/**
 * The clinics that work in this tick: finished, standing, and with the fuel that gun turrets need
 * (AC-BLD-009.3). Look them up once per tick.
 */
export function workingClinics(state: MissionState): Building[] {
  const clinics = state.buildings.filter(
    (building) => helpsLiving(building) && building.finished && building.health > 0,
  );
  return clinics.length > 0 && turretsActive(factionFuel(state, HELPED)) ? clinics : [];
}
