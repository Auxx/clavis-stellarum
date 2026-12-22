import type { Command } from '../commands';
import type { Faction } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { MissionState } from '../mission';
import type { BuildingType, UnitType } from '../values';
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

/**
 * A building a scenario starts with. Its top-left tile is a whole number of tiles
 * from the start of blue (`B`).
 */
export interface ScenarioBuilding {
  type: BuildingType;
  faction: Faction;
  dx: number;
  dy: number;
  /** For a building that is still rising, how much of it is built, above 0 and below 1. Leave out when it is finished. */
  built?: number;
}

/** How a mission starts: the map and who is on it. */
export interface Scenario {
  name: string;
  map: MapDefinition;
  units: ScenarioUnit[];
  /** Leave out for none. */
  buildings?: ScenarioBuilding[];
  /**
   * Keeps a development scenario going. Called before the first tick and after every
   * one. It may add units, and returns the commands for the next tick. It works only
   * from the state, so that the mission can still be repeated.
   */
  script?: (state: MissionState) => readonly Command[];
}

/**
 * The scenarios of the game, by name. Those only for development are in
 * `dev-scenarios.ts`.
 */
export const SCENARIOS: Record<string, Scenario> = {
  [TEST_MISSION.name]: TEST_MISSION,
};
