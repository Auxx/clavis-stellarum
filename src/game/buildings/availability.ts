import type { Faction } from '../faction';
import type { MapData } from '../map/map-data';
import type { BuildingType, CityBuildingType } from '../values';
import { type Building } from './building';
import { buildingsOf } from './queries';

/**
 * What can be constructed. The camp centre comes from deploying a mobile camp instead. The survey
 * rig (AC-TUT-003.8), red's broadcast tower (REQ-BLD-007), green's gene clinic (REQ-BLD-009), the head
 * office (REQ-BLD-011) and what stands in the central city (AC-WAR-003.4) are there from the start.
 */
export type ConstructibleType = Exclude<
  BuildingType,
  'campCentre' | 'surveyRig' | 'broadcastTower' | 'geneClinic' | 'headOffice' | CityBuildingType
>;

/** The finished building each one needs first (AC-BLD-002.2). */
export const NEEDS: Record<ConstructibleType, BuildingType> = {
  fuelPlant: 'campCentre',
  substrateRefinery: 'fuelPlant',
  waterPump: 'fuelPlant',
  fuelRig: 'fuelPlant',
  capacitorBank: 'vehicleFactory',
  barracks: 'fuelPlant',
  vehicleFactory: 'substrateRefinery',
  radar: 'barracks',
  gunTurret: 'barracks',
  wall: 'campCentre',
};

/** In the order the construction menu lists them. */
export const CONSTRUCTIBLE_TYPES = Object.keys(NEEDS) as ConstructibleType[];

/** What a mission on this map offers that doesn't say: everything that can stand there (AC-BLD-010.2). */
export function constructibleOn({ fuelLeft }: Pick<MapData, 'fuelLeft'>): ConstructibleType[] {
  return CONSTRUCTIBLE_TYPES.filter((type) => type !== 'fuelRig' || fuelLeft !== null);
}

/** The buildings that only one faction constructs (AC-BLD-008.1). */
const UNIQUE_BUILDINGS: Partial<Record<ConstructibleType, Faction>> = { capacitorBank: 'blue' };

/** The buildings that a faction constructs in this mission, which may not offer all of them. */
export function buildingsMadeBy(
  { canMake }: { canMake: { buildings: readonly ConstructibleType[] } },
  faction: Faction,
): ConstructibleType[] {
  return canMake.buildings.filter((type) => (UNIQUE_BUILDINGS[type] ?? faction) === faction);
}

/** Whether a building can be constructed, and if not, what is missing. */
export interface Availability {
  available: boolean;
  /** The building the player needs first, or null if it is available. */
  missing: BuildingType | null;
}

/** Whether a faction owns a finished building of the type. */
export function ownsFinished(
  state: { buildings: readonly Building[] },
  faction: Faction,
  type: BuildingType,
): boolean {
  return buildingsOf(state, faction, type).some(({ finished }) => finished);
}

/** Whether a faction has the finished building that a type needs, and what it lacks if not. */
export function availability(
  state: { buildings: readonly Building[] },
  faction: Faction,
  type: ConstructibleType,
): Availability {
  const needs = NEEDS[type];
  return ownsFinished(state, faction, needs)
    ? { available: true, missing: null }
    : { available: false, missing: needs };
}
