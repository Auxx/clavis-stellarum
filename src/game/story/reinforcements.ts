import { isClear } from '../buildings/exit';
import { TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import { type MapData, type TilePosition, tileIndex } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { nearestTile } from '../path/nearest-tile';
import { orderMove } from '../units/order-move';
import { createUnit, type Point } from '../units/unit';
import type { UnitType } from '../values';
import { isTileInSight } from '../vision';

/** A side of the map. */
export type MapEdge = 'north' | 'east' | 'south' | 'west';

/** Units that come in from an edge of the map. */
export interface Reinforcements {
  faction: Faction;
  units: readonly UnitType[];
  edge: MapEdge;
  /** Where they go once they are on the map, in tiles. */
  to: Point;
}

/** Those that haven't appeared yet. Plain data (A-1.13). */
export interface Arrival extends Reinforcements {
  units: UnitType[];
  /** No way in is looked for before this tick, after a search that found none. */
  retryTick: number;
}

/** Which way a unit faces at each edge, into the map, as `Unit` angles are given. */
const INWARDS: Record<MapEdge, number> = {
  north: Math.PI / 2,
  east: Math.PI,
  south: -Math.PI / 2,
  west: 0,
};

/**
 * Sends units in from an edge of the map to a place (AC-TUT-001.6). They appear from the
 * next time `arrive` runs.
 */
export function sendFromEdge(
  state: MissionState,
  { faction, units, edge, to }: Reinforcements,
): void {
  state.arrivals.push({
    faction,
    units: [...units],
    edge,
    to: { x: to.x, y: to.y },
    retryTick: 0,
  });
}

/**
 * Puts the units that are on their way on free tiles at their edge that the player can't
 * see, and from which there is a way to where they are going (AC-TUT-001.6). Those that
 * find no room come in a later tick. Run it every tick, after `look`.
 */
export function arrive(state: MissionState): void {
  if (state.arrivals.length === 0) return;
  for (const arrival of state.arrivals) bringIn(state, arrival);
  state.arrivals = state.arrivals.filter(({ units }) => units.length > 0);
}

function bringIn(state: MissionState, arrival: Arrival): void {
  const { map, blocked } = state;
  const { faction, units, edge, to } = arrival;
  // Found first, so that nothing is searched while there is nowhere to appear.
  const candidates = new Set<number>();
  for (const { x, y } of edgeTiles(map, edge)) {
    // Blue is the player, whichever faction arrives.
    if (isBlocked(blocked, x, y) || isTileInSight(state, 'blue', x, y)) continue;
    if (units.some((type) => isClear(state, type, x + 0.5, y + 0.5))) {
      candidates.add(tileIndex(map, x, y));
    }
  }
  if (candidates.size === 0) {
    // They come in the very tick that the edge is free.
    arrival.retryTick = 0;
    return;
  }
  if (state.tick < arrival.retryTick) return;

  // The candidates that there is a way to, the shortest walk first. The search starts
  // beside the place, which may lie inside a building.
  const reached: number[] = [];
  const start = freeTileNearest(state, to);
  if (start) {
    nearestTile(
      blocked,
      start,
      (index) => {
        if (candidates.has(index)) reached.push(index);
        return reached.length === candidates.size;
      },
      () => false,
      0,
    );
  }
  if (reached.length === 0) {
    // A search without a way goes through much of the map, so not in every tick.
    arrival.retryTick = state.tick + TICK_RATE;
    return;
  }

  const angle = INWARDS[edge];
  const placed: number[] = [];
  for (const index of reached) {
    const x = (index % map.width) + 0.5;
    const y = Math.floor(index / map.width) + 0.5;
    const next = units.findIndex((type) => isClear(state, type, x, y));
    const type = units[next];
    if (type === undefined) continue;
    units.splice(next, 1);
    const unit = createUnit(state, type, faction, x, y);
    unit.hullAngle = unit.prevHullAngle = angle;
    unit.turretAngle = unit.prevTurretAngle = angle;
    placed.push(unit.id);
  }
  orderMove(state, placed, to.x, to.y);
}

/** The outermost row or column of tiles at an edge. */
function edgeTiles({ width, height }: MapData, edge: MapEdge): TilePosition[] {
  if (edge === 'north' || edge === 'south') {
    const y = edge === 'north' ? 0 : height - 1;
    return Array.from({ length: width }, (_, x) => ({ x, y }));
  }
  const x = edge === 'west' ? 0 : width - 1;
  return Array.from({ length: height }, (_, y) => ({ x, y }));
}

/** The free tile whose middle is nearest to a point in a straight line, if there is any. */
function freeTileNearest({ blocked }: MissionState, point: Point): TilePosition | undefined {
  let nearest: TilePosition | undefined;
  let nearestDistance = Infinity;
  for (let y = 0; y < blocked.height; y++) {
    for (let x = 0; x < blocked.width; x++) {
      const distance = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
      if (distance < nearestDistance && !isBlocked(blocked, x, y)) {
        nearest = { x, y };
        nearestDistance = distance;
      }
    }
  }
  return nearest;
}
