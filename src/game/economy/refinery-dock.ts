import { type Building, distanceToBuilding } from '../buildings/building';
import { ringAround } from '../buildings/exit';
import type { Faction } from '../faction';
import { inBounds, tileIndex } from '../map/map-data';
import type { MissionState } from '../mission';
import type { Point, Unit } from '../units/unit';

/**
 * How far from the edge of a refinery a harvester can unload, in tiles. More than from the
 * tile next to it, so that one that was pushed aside, or shares its tile, can unload too.
 */
const REACH = 1.6;

export function isAtRefinery(refinery: Building, place: Point): boolean {
  return distanceToBuilding(refinery, place) <= REACH;
}

/** A finished refinery of a faction, or undefined. */
export function refineryOf(
  state: MissionState,
  faction: Faction,
  id: number | null,
): Building | undefined {
  return state.buildings.find(
    (building) => building.id === id && isWorkingRefinery(building, faction),
  );
}

/** Whether a building is a refinery of a faction that takes loads: finished and standing. */
export function isWorkingRefinery(building: Building, faction: Faction): boolean {
  return (
    building.type === 'substrateRefinery' &&
    building.faction === faction &&
    building.finished &&
    building.health > 0
  );
}

/**
 * The tiles at which harvesters of a faction unload and wait for their turn: those that
 * touch a refinery. Gives the id of the refinery for the index of each tile. With an id,
 * only those of that refinery.
 */
export function dockTiles(
  state: MissionState,
  faction: Faction,
  onlyId: number | null,
): Map<number, number> {
  const tiles = new Map<number, number>();
  for (const building of state.buildings) {
    if (!isWorkingRefinery(building, faction) || (onlyId !== null && building.id !== onlyId))
      continue;
    for (const { x, y } of ringAround(building, 1)) {
      if (!inBounds(state.map, x, y)) continue;
      const index = tileIndex(state.map, x, y);
      // Between two refineries, the tile belongs to the older one.
      if (!tiles.has(index)) tiles.set(index, building.id);
    }
  }
  return tiles;
}

/**
 * Who may unload at each refinery in this tick, by the ids of the refinery and the
 * harvester: the one that is unloading, or else the one that has waited longest
 * (AC-ECO-002.5).
 */
export function unloadingTurns(harvesters: readonly Unit[]): Map<number, number> {
  const turns = new Map<number, number>();
  const since = new Map<number, number>();
  for (const { id, harvest } of harvesters) {
    if (!harvest || harvest.refineryId === null) continue;
    if (harvest.phase !== 'waiting' && harvest.phase !== 'unloading') continue;
    const came = harvest.phase === 'unloading' ? -1 : harvest.arrivedTick;
    // Of two that came in the same tick, the older one is first in the list.
    if (came >= (since.get(harvest.refineryId) ?? Infinity)) continue;
    since.set(harvest.refineryId, came);
    turns.set(harvest.refineryId, id);
  }
  return turns;
}
