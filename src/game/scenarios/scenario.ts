import type { Faction } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { UnitType } from '../values';
import { TEST_MISSION } from './test-mission';

/** A unit a scenario starts with, a whole number of tiles from the start of blue (`B`). */
export interface ScenarioUnit {
  type: UnitType;
  faction: Faction;
  dx: number;
  dy: number;
  /** Which way it faces, as `Unit` angles are given. Right if not said. */
  angle?: number;
}

/** How a mission starts: the map and who is on it. */
export interface Scenario {
  name: string;
  map: MapDefinition;
  units: ScenarioUnit[];
}

/**
 * The scenarios of the game, by name. Those only for development are in
 * `dev-scenarios.ts`.
 */
export const SCENARIOS: Record<string, Scenario> = {
  [TEST_MISSION.name]: TEST_MISSION,
};
