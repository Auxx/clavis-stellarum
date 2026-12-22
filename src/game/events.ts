import type { Faction } from './faction';
import type { BuildingType } from './values';

/** A building was destroyed in this tick. The position is that of its middle, in tiles. */
export interface BuildingDestroyed {
  type: 'destroyed';
  kind: 'building';
  id: number;
  buildingType: BuildingType;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * Something that happened in a tick, for the interface to show. Plain data (A-1.13).
 * The mission state holds only those of the last tick.
 */
export type MissionEvent = BuildingDestroyed;
