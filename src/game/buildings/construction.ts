import { constructionTicksOf } from '../bonuses';
import { isDraining } from '../economy/fuel-deposit';
import { missingFor, refund, type Cost, spend } from '../economy/resources';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { freeRect } from '../path/blocked-grid';
import { createUnit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';
import { type BuildingType, VALUES } from '../values';
import { availability, buildingsMadeBy, type ConstructibleType, NEEDS } from './availability';
import { type Building, footprintOf, middleOf, placeBuilding } from './building';
import { ringAround } from './exit';
import {
  canPlace,
  type LineReason,
  type PlaceCheck,
  placeableTiles,
  type PlaceReason,
} from './placement';
import { mainPartBeside, pushAside } from './push-aside';

/** What a building costs. Only substrate, in this version. */
export function costOf(type: BuildingType) {
  return { substrate: VALUES.buildings[type].substrate };
}

/**
 * The unfinished building that a camp centre is constructing, if any (AC-BLD-002.6). One
 * that was destroyed earlier in the tick is still in the list, but no longer counts.
 * Allocates nothing, because the renderer asks in every frame.
 */
export function constructionOf(
  state: { buildings: readonly Building[] },
  campId: number,
): Building | undefined {
  for (const building of state.buildings) {
    if (building.campId === campId && !building.finished && building.health > 0) return building;
  }
  return undefined;
}

/** Whether the camp centre is already constructing a building (AC-BLD-002.6). */
export function isBusy(state: MissionState, campId: number): boolean {
  return constructionOf(state, campId) !== undefined;
}

/** Why a building can't be constructed at a place. */
export type ConstructionRefusal =
  | PlaceReason
  /** The player lacks the building that this one needs first. */
  | 'unavailable'
  /** The camp centre it would belong to is constructing another building (AC-BLD-002.6). */
  | 'busy'
  /** The player can't afford it. */
  | 'cost';

/** Whether a building would be started at a place. */
export interface ConstructionCheck {
  /** The tiles that are in the way, and the camp centre it would belong to. */
  place: PlaceCheck;
  /** Null if the building would be started. */
  refusal: ConstructionRefusal | null;
}

/**
 * What a command to construct a building at a place would meet, without changing anything,
 * so that the player can be shown it beforehand.
 */
export function checkConstruction(
  state: MissionState,
  faction: Faction,
  type: ConstructibleType,
  tileX: number,
  tileY: number,
): ConstructionCheck {
  const place = canPlace(state, faction, type, tileX, tileY);
  const { reason, campId } = place;
  return { place, refusal: refusalOf(state, faction, type, reason, campId, costOf(type)) };
}

/**
 * The tiles where a building of a type can be constructed now, to show the player
 * (AC-BLD-002.13, D-22.9). Leaves out the places of a camp centre that is busy, and those of
 * the ones in `alsoBusy`. Whether the player can afford the building makes no difference.
 */
export function constructibleTiles(
  state: MissionState,
  faction: Faction,
  type: ConstructibleType,
  alsoBusy: readonly number[] = [],
): TilePosition[] {
  return placeableTiles(
    state,
    faction,
    type,
    (campId) => !isBusy(state, campId) && !alsoBusy.includes(campId),
  );
}

/** Whether the mission offers a building, and the faction has what it needs first. */
export function mayConstruct(
  state: MissionState,
  faction: Faction,
  type: ConstructibleType,
): boolean {
  return (
    buildingsMadeBy(state, faction).includes(type) && availability(state, faction, type).available
  );
}

/**
 * The first thing that stops a construction, or null: the building isn't available, the place
 * is refused, the camp centre is busy, or the cost can't be paid. The same for a building and
 * for a line of walls, whose place may also be refused as no line.
 */
export function refusalOf<Reason extends LineReason>(
  state: MissionState,
  faction: Faction,
  type: ConstructibleType,
  reason: Reason | null,
  campId: number | null,
  cost: Cost,
): Reason | Exclude<ConstructionRefusal, PlaceReason> | null {
  if (!mayConstruct(state, faction, type)) return 'unavailable';
  if (reason !== null || campId === null) return reason;
  if (isBusy(state, campId)) return 'busy';
  return missingFor(state.resources[faction], cost).length > 0 ? 'cost' : null;
}

/**
 * Starts constructing a building with its top-left tile at a position, and returns it.
 * Takes the full cost at once, places the unfinished building and moves units aside
 * (AC-ECO-001.2, AC-BLD-002.8). Does nothing, and returns undefined, if the building
 * isn't available, the place isn't allowed, the camp centre it would belong to is
 * constructing another building, or the faction can't afford it.
 */
export function constructBuilding(
  state: MissionState,
  faction: Faction,
  type: ConstructibleType,
  tileX: number,
  tileY: number,
): Building | undefined {
  // A command may carry anything, and the camp centre only comes from deploying.
  if (!Object.hasOwn(NEEDS, type)) return undefined;
  // Asked first, because looking at the place may search the map.
  if (!mayConstruct(state, faction, type)) return undefined;
  const { place, refusal } = checkConstruction(state, faction, type, tileX, tileY);
  if (refusal !== null || place.campId === null) return undefined;
  spend(state.resources[faction], costOf(type));
  const building = placeBuilding(state, type, faction, tileX, tileY, {
    finished: false,
    campId: place.campId,
  });
  pushAside(state, [footprintOf(building)]);
  state.events.push({
    type: 'constructionBegan',
    buildingType: type,
    faction,
    ...middleOf(building),
  });
  return building;
}

/**
 * Removes an unfinished building of a faction, frees its tiles and returns its full cost
 * (AC-BLD-002.7). Says whether it did. Refused for a finished building and for a camp
 * centre, which deploying put there and which can't be undone (AC-BLD-001.3).
 */
export function cancelConstruction(
  state: MissionState,
  faction: Faction,
  buildingId: number,
): boolean {
  const building = state.buildings.find(({ id }) => id === buildingId);
  if (!building || building.faction !== faction || building.finished) return false;
  if (building.type === 'campCentre') return false;
  // A line of walls is one construction, so it is cancelled as a whole (AC-BLD-006.3). It is
  // the unfinished walls of the camp centre, which constructs one thing at a time.
  const { campId } = building;
  const cancelled =
    building.type === 'wall' && campId !== undefined
      ? state.buildings.filter(
          (other) => other.type === 'wall' && !other.finished && other.campId === campId,
        )
      : [building];
  const gone = new Set(cancelled);
  state.buildings = state.buildings.filter((other) => !gone.has(other));
  for (const one of cancelled) {
    freeRect(state.blocked, footprintOf(one));
    if (one.health > 0) refund(state.resources[faction], costOf(one.type));
  }
  return true;
}

/**
 * Lets the buildings that are rising rise by one tick, and finishes those that have
 * been rising for their build time (AC-BLD-002.5). A building that a camp centre is
 * constructing stops rising when the camp centre is gone, and stays unfinished
 * (AC-BLD-004.3). A finished refinery comes with a harvester (AC-BLD-002.9).
 *
 * Of the unfinished buildings of one camp centre, which are the walls of a line, only the
 * first rises, and the next starts in the tick after it is finished (AC-BLD-006.3).
 *
 * What was destroyed earlier in the tick is still in the list, but no longer counts.
 */
export function riseBuildings(state: MissionState): void {
  /** The camp centres that have had their turn in this tick. */
  const seen = new Set<number>();
  for (const building of state.buildings) {
    if (building.finished || building.health <= 0) continue;
    const { campId } = building;
    if (campId !== undefined) {
      if (seen.has(campId)) continue;
      seen.add(campId);
      if (!state.buildings.some(({ id, health }) => id === campId && health > 0)) continue;
    }
    building.builtTicks++;
    const { type, faction } = building;
    if (building.builtTicks < constructionTicksOf(state, type, faction)) continue;
    building.finished = true;
    if (building.type === 'substrateRefinery') addHarvester(state, building);
    if (isDraining(state.map, building)) {
      const { id } = building;
      state.events.push({ type: 'drainingBegan', id, faction, ...middleOf(building) });
    }
  }
}

/**
 * Adds a harvester of the refinery's faction on the nearest free tile, one that no unit
 * stands on if there is one, and never in a pocket that the refinery cuts off.
 */
function addHarvester(state: MissionState, refinery: Building): void {
  const radius = UNIT_RADIUS.harvester;
  const isUsable = mainPartBeside(state.blocked, footprintOf(refinery));
  const reach = Math.max(state.map.width, state.map.height);
  for (let distance = 1; distance <= reach; distance++) {
    const free = ringAround(refinery, distance).filter(({ x, y }) => isUsable(x, y));
    const spot =
      free.find(({ x, y }) =>
        state.units.every(
          (unit) =>
            Math.hypot(unit.x - (x + 0.5), unit.y - (y + 0.5)) >= UNIT_RADIUS[unit.type] + radius,
        ),
      ) ?? free[0];
    if (spot) {
      createUnit(state, 'harvester', refinery.faction, spot.x + 0.5, spot.y + 0.5);
      return;
    }
  }
}
