import { HUB_BUILDINGS, type HubBuilding } from '../campaign/visit';
import type { MissionEvent } from '../events';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { Point, Unit } from '../units/unit';
import type { BuildingType } from '../values';
import { type Building, distanceToBuilding, footprintOf } from './building';

/** What `hasCamp` needs of the mission state. */
interface WithCamps extends WithBuildings {
  units: readonly Unit[];
}

/** What the queries need of the mission state. */
interface WithBuildings {
  buildings: readonly Building[];
}

/** The building that takes up a tile, finished or not. */
export function buildingAt({ buildings }: WithBuildings, tile: TilePosition): Building | undefined {
  return buildings.find((building) => {
    const { x, y, width, height } = footprintOf(building);
    return tile.x >= x && tile.x < x + width && tile.y >= y && tile.y < y + height;
  });
}

/** A faction's buildings, all of them or those of one type, finished or not, oldest first. */
export function buildingsOf(
  { buildings }: WithBuildings,
  faction: Faction,
  type?: BuildingType,
): Building[] {
  return buildings.filter(
    (building) => building.faction === faction && (type === undefined || building.type === type),
  );
}

/** A faction has a camp centre, finished or rising, or a mobile camp, or one that is being built. */
export function hasCamp(state: WithCamps, faction: Faction): boolean {
  if (buildingsOf(state, faction, 'campCentre').length > 0) return true;
  if (state.units.some((unit) => unit.faction === faction && unit.type === 'mobileCamp')) {
    return true;
  }
  // The first in a queue is the one in progress. One that waits behind another isn't started.
  return state.buildings.some(
    ({ faction: owner, finished, health, production }) =>
      owner === faction && finished && health > 0 && production?.queue[0] === 'mobileCamp',
  );
}

/** The hub building that an event says was destroyed, if it is one. */
export function destroyedHubBuilding(event: MissionEvent): HubBuilding | undefined {
  if (event.type !== 'destroyed' || event.kind !== 'building') return undefined;
  return HUB_BUILDINGS.find((building) => building === event.buildingType);
}

/**
 * The building whose edge is nearest to a point, the first of them if several are
 * equally near. Takes a list, such as one from `buildingsOf`, so that the caller
 * decides which ones count.
 */
export function nearestBuilding(
  buildings: readonly Building[],
  point: Point,
): Building | undefined {
  let nearest: Building | undefined;
  let nearestDistance = Infinity;
  for (const building of buildings) {
    const distance = distanceToBuilding(building, point);
    if (distance < nearestDistance) {
      nearest = building;
      nearestDistance = distance;
    }
  }
  return nearest;
}
