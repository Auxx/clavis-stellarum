import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { Point } from '../units/unit';
import type { BuildingType } from '../values';
import { type Building, distanceToBuilding, footprintOf } from './building';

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
