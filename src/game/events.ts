import type { Faction } from './faction';
import type { BuildingType, UnitType, WeaponType } from './values';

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

/** A unit was destroyed in this tick. The position is in tiles. */
export interface UnitDestroyed {
  type: 'destroyed';
  kind: 'unit';
  id: number;
  unitType: UnitType;
  faction: Faction;
  x: number;
  y: number;
}

/**
 * A unit that its owner is told about was damaged in this tick. Not recorded again for
 * a while (AC-UNT-006.3). The position is in tiles.
 */
export interface UnitUnderAttack {
  type: 'underAttack';
  kind: 'unit';
  id: number;
  unitType: UnitType;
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
export type MissionEvent = BuildingDestroyed | UnitDestroyed | UnitUnderAttack | ShotFired;
