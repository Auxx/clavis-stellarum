import { isClear } from '../buildings/exit';
import { largestPart } from '../buildings/push-aside';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { type MapData, type TilePosition, tileIndex } from '../map/map-data';
import type { MissionState } from '../mission';
import type { BlockedGrid } from '../path/blocked-grid';
import { nearestTile } from '../path/nearest-tile';
import { hasGivenUp } from '../enemy/gave-up';
import { joinRaid } from '../enemy/raids';
import { orderMove } from '../units/order-move';
import { createUnit, type Point } from '../units/unit';
import { hasShowpiece, isShowpiece } from '../units/unit-traits';
import { type UnitType, VALUES } from '../values';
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
  /**
   * The id of a unit or building of the player's. The units go for it as raiders do, and attack
   * what they meet on the way. Leave out for units that only go to the place.
   */
  target?: number;
}

/** A group at an edge of the map, with those of it that haven't appeared yet. */
export interface EdgeGroup extends Omit<Reinforcements, 'target'> {
  units: UnitType[];
  /** The ticks in which none of them found a place. */
  waited: number;
}

/** Reinforcements that haven't all appeared yet. Plain data (A-1.13). */
export interface Arrival extends EdgeGroup, Pick<Reinforcements, 'target'> {
  units: UnitType[];
  /** The key of the raid that those with a target are in, once the first of them have come. */
  raid?: number;
}

/** The player, whichever faction arrives. */
const PLAYER: Faction = 'blue';

/** Which way a unit faces at each edge, into the map, as `Unit` angles are given. */
const INWARDS: Record<MapEdge, number> = {
  north: Math.PI / 2,
  east: Math.PI,
  south: -Math.PI / 2,
  west: 0,
};

/**
 * Sends units in from an edge of the map to a place (AC-TUT-001.6). They appear from the
 * next time `arrive` runs. Nobody comes from a side that has given up (AC-WAR-011.6).
 */
export function sendFromEdge(
  state: MissionState,
  { faction, units, edge, to, target }: Reinforcements,
): void {
  if (hasGivenUp(state, faction)) return;
  state.arrivals.push({
    faction,
    units: [...units],
    waited: 0,
    edge,
    to: { x: to.x, y: to.y },
    ...(target === undefined ? {} : { target }),
  });
}

/**
 * Puts the units that are on their way on free tiles at their edge that the player can't
 * see (AC-TUT-001.6). Those that find no room come in a later tick. If the player watches the whole
 * edge for too long, they come in sight, or the mission would never go on. Run it every tick, after
 * `look`.
 */
export function arrive(state: MissionState): void {
  if (state.arrivals.length === 0) return;
  const isPlayers = ({ faction }: Arrival) => faction === PLAYER;
  let playerCame = false;
  for (const arrival of state.arrivals.filter(isPlayers)) {
    if (bringIn(state, arrival)) playerCame = true;
  }
  // What the player's new units see is known in the next tick, so enemies wait for that.
  if (!playerCame) {
    for (const arrival of state.arrivals) if (!isPlayers(arrival)) bringIn(state, arrival);
  }
  state.arrivals = state.arrivals.filter(({ units }) => units.length > 0);
}

/** Lets in those there is room for, as raiders if they have a target, and says whether any came. */
function bringIn(state: MissionState, arrival: Arrival): boolean {
  const placed = enterFromEdge(state, arrival);
  if (arrival.target !== undefined && placed.length > 0) {
    arrival.raid = joinRaid(state, arrival.faction, arrival.raid, placed, arrival.target);
  }
  return placed.length > 0;
}

/**
 * Lets as many units of a group appear as there is room for, takes them out of its list, and
 * returns their ids. Counts how long the group has waited. A showpiece of a side that has one already
 * never comes (D-8.7). Must run after `look`.
 */
export function enterFromEdge(state: MissionState, group: EdgeGroup): number[] {
  const { faction, units, edge, to } = group;
  const { map, blocked } = state;
  dropSecondShowpieces(state, faction, units);
  if (units.length === 0) return [];
  // There is a way between any two places in it, so nobody is stuck at the edge.
  const isUsable = largestPart(blocked);
  const types = [...new Set(units)];
  const free = new Set<number>();
  const mayBeSeen = group.waited >= secondsToTicks(VALUES.story.arrivalPatience);
  for (const { x, y } of edgeTiles(map, edge)) {
    if (!isUsable(x, y) || (!mayBeSeen && isTileInSight(state, PLAYER, x, y))) continue;
    if (types.some((type) => isClear(state, type, x + 0.5, y + 0.5)))
      free.add(tileIndex(map, x, y));
  }
  // The place itself may be inside a building, or closed off by one.
  const start = free.size > 0 ? nearestUsable(blocked, isUsable, to) : undefined;
  if (!start) {
    group.waited++;
    return [];
  }

  // The free tiles, the shortest walk to the place first.
  const inOrder: number[] = [];
  nearestTile(
    blocked,
    start,
    (index) => {
      if (free.has(index)) inOrder.push(index);
      return inOrder.length === free.size;
    },
    () => false,
    0,
  );

  const angle = INWARDS[edge];
  const placed: number[] = [];
  for (const index of inOrder) {
    if (units.length === 0) break;
    const x = (index % map.width) + 0.5;
    const y = Math.floor(index / map.width) + 0.5;
    // Asked again, because those before it take up room too.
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
  if (placed.length === 0) group.waited++;
  return placed;
}

/** Takes the showpieces out of a list of units that would be more than the one a side may have. */
function dropSecondShowpieces(state: MissionState, faction: Faction, units: UnitType[]): void {
  if (!units.some(isShowpiece)) return;
  let hasOne = hasShowpiece(state, faction);
  const kept = units.filter((type) => {
    if (!isShowpiece(type)) return true;
    const isFirst = !hasOne;
    hasOne = true;
    return isFirst;
  });
  units.splice(0, units.length, ...kept);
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

/** The usable tile whose middle is nearest to a point in a straight line, if there is any. */
function nearestUsable(
  { width, height }: BlockedGrid,
  isUsable: (x: number, y: number) => boolean,
  point: Point,
): TilePosition | undefined {
  let nearest: TilePosition | undefined;
  let nearestDistance = Infinity;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x + 0.5 - point.x, y + 0.5 - point.y);
      if (distance < nearestDistance && isUsable(x, y)) {
        nearest = { x, y };
        nearestDistance = distance;
      }
    }
  }
  return nearest;
}
