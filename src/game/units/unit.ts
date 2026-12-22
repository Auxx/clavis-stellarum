import type { Faction } from '../faction';
import { type UnitType, VALUES } from '../values';

/**
 * What a unit has been told to do. No orders exist until #17, so a unit has
 * none yet.
 */
export type Order = never;

/**
 * A unit in the mission. Plain data (A-1.13). Positions are in tiles. Angles are
 * in radians, as `Math.atan2(dy, dx)` gives them: 0 points right and they grow
 * clockwise on the screen. The turret's angle is its own direction on the map, not
 * relative to the hull. The previous position and angles are those of the tick
 * before, so the renderer can blend between ticks (A-1.10).
 */
export interface Unit {
  id: number;
  type: UnitType;
  faction: Faction;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hullAngle: number;
  turretAngle: number;
  prevHullAngle: number;
  prevTurretAngle: number;
  health: number;
  /** The first tick on which its weapon can fire again; 0 for a weapon that is loaded. */
  nextShotTick: number;
  /** The current order, or null for none. */
  order: Order | null;
}

/** The part of the mission state that holds units. */
export interface UnitStore {
  units: Unit[];
  /** The id the next unit gets. Ids are never reused. */
  nextUnitId: number;
}

/** Adds a unit at full health, standing at a position in tiles, and returns it. */
export function createUnit(
  state: UnitStore,
  type: UnitType,
  faction: Faction,
  x: number,
  y: number,
): Unit {
  const unit: Unit = {
    id: state.nextUnitId++,
    type,
    faction,
    x,
    y,
    prevX: x,
    prevY: y,
    hullAngle: 0,
    turretAngle: 0,
    prevHullAngle: 0,
    prevTurretAngle: 0,
    health: VALUES.units[type].health,
    nextShotTick: 0,
    order: null,
  };
  state.units.push(unit);
  return unit;
}

/** The soldiers a squad shows (AC-UNT-002.2): 4 at full health, 1 below a quarter. */
export function soldiersShown(unit: Unit): number {
  const share = unit.health / VALUES.units[unit.type].health;
  return Math.min(4, Math.max(1, Math.ceil(share * 4)));
}
