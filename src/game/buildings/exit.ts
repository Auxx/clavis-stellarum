import type { MissionState } from '../mission';
import type { TilePosition } from '../map/map-data';
import { isBlocked } from '../path/blocked-grid';
import { createUnit, type Point, type Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';
import type { UnitType } from '../values';
import { type Building, footprintOf } from './building';

/** The ring of tiles at a distance from the edge of a building, from the row below it round to the left. */
export function ringAround(building: Building, distance: number): TilePosition[] {
  const { x, y, width, height } = footprintOf(building);
  const left = x - distance;
  const top = y - distance;
  const right = x + width - 1 + distance;
  const bottom = y + height - 1 + distance;
  const tiles: TilePosition[] = [];
  for (let tx = left; tx <= right; tx++) tiles.push({ x: tx, y: bottom });
  for (let ty = bottom - 1; ty >= top; ty--) tiles.push({ x: right, y: ty });
  for (let tx = right - 1; tx >= left; tx--) tiles.push({ x: tx, y: top });
  for (let ty = top + 1; ty < bottom; ty++) tiles.push({ x: left, y: ty });
  return tiles;
}

/**
 * The tiles a finished unit can leave a building onto: the tiles touching it, the row
 * below first. Taken from the ring around the building so that raids can reuse them.
 */
export function exitTiles(building: Building): TilePosition[] {
  return ringAround(building, 1);
}

/** Where units gather when the player hasn't set a point: just outside the exit, below the building. */
export function defaultRally(building: Building): Point {
  const { x, y, width, height } = footprintOf(building);
  return { x: x + width / 2, y: y + height + 1.5 };
}

/** Whether a unit of a type fits at a place, clear of the units already there. */
function isClear(state: MissionState, type: UnitType, x: number, y: number): boolean {
  return state.units.every(
    (unit) => Math.hypot(unit.x - x, unit.y - y) >= UNIT_RADIUS[unit.type] + UNIT_RADIUS[type],
  );
}

/**
 * Puts a new unit of the building's faction on the first free exit tile, in its middle,
 * and returns it. Returns undefined, and makes nothing, if every exit tile is rock, under
 * a building or crowded by units (AC-BLD-003.6).
 */
export function createAtExit(
  state: MissionState,
  building: Building,
  type: UnitType,
): Unit | undefined {
  const spot = exitTiles(building).find(
    ({ x, y }) => !isBlocked(state.blocked, x, y) && isClear(state, type, x + 0.5, y + 0.5),
  );
  return spot && createUnit(state, type, building.faction, spot.x + 0.5, spot.y + 0.5);
}
