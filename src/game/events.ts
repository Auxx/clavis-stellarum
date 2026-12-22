import type { Faction } from './faction';
import type { BuildingType, WeaponType } from './values';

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

/** A unit fired a shot in this tick. The positions are in tiles, as they were then. */
export interface ShotFired {
  type: 'fired';
  weapon: WeaponType;
  faction: Faction;
  shooterId: number;
  targetId: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/**
 * Something that happened in a tick, for the interface to show. Plain data (A-1.13).
 * The mission state holds only those of the last tick.
 */
export type MissionEvent = BuildingDestroyed | ShotFired;
