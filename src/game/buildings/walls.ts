import { type Cost, spend } from '../economy/resources';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { footprintOf, middleOf, placeBuilding, type Building } from './building';
import { costOf, type ConstructionRefusal, mayConstruct, refusalOf } from './construction';
import { canPlaceLine, type LineCheck } from './placement';
import { pushAside } from './push-aside';

/** Why a line of walls can't be constructed: as for a building, or because it is no line. */
export type WallsRefusal = ConstructionRefusal | 'notALine';

/** Whether a line of walls would be started. */
export interface WallsCheck {
  /** The tiles that get a wall and those that don't, and the camp centre the line belongs to. */
  place: LineCheck;
  /** What the walls that are left cost together. */
  cost: Cost;
  /** Null if the line would be started. */
  refusal: WallsRefusal | null;
}

/**
 * What a command to construct a line of walls would meet, without changing anything, so that
 * the player can be shown it beforehand (AC-BLD-006.2). Asks in the order that a building is
 * asked: whether walls are available, the place, whether the camp centre is busy, the cost.
 */
export function checkWalls(
  state: MissionState,
  faction: Faction,
  from: TilePosition,
  to: TilePosition,
): WallsCheck {
  const place = canPlaceLine(state, faction, from, to);
  const cost = { substrate: place.tiles.length * costOf('wall').substrate };
  const refusal = refusalOf(state, faction, 'wall', place.reason, place.campId, cost);
  return { place, cost, refusal };
}

/**
 * Starts constructing a line of walls and returns them, the first end first. Takes the cost of
 * all of them at once, places them unfinished for one camp centre, and moves units aside once
 * for the line as a whole (AC-ECO-001.2, AC-BLD-002.8, AC-BLD-006.1 to 006.3). Does nothing, and
 * returns nothing, if the line is refused. They rise one after another (`riseBuildings`).
 */
export function constructWalls(
  state: MissionState,
  faction: Faction,
  from: TilePosition,
  to: TilePosition,
): Building[] {
  // Asked first, because looking at the place may search the map.
  if (!mayConstruct(state, faction, 'wall')) return [];
  const { place, cost, refusal } = checkWalls(state, faction, from, to);
  const { campId } = place;
  if (refusal !== null || campId === null) return [];
  spend(state.resources[faction], cost);
  const walls = place.tiles.map(({ x, y }) =>
    placeBuilding(state, 'wall', faction, x, y, { finished: false, campId }),
  );
  pushAside(state, walls.map(footprintOf));
  const first = walls[0];
  const last = walls.at(-1);
  if (first && last) {
    // Once for the line, in its middle.
    const start = middleOf(first);
    const end = middleOf(last);
    const x = (start.x + end.x) / 2;
    const y = (start.y + end.y) / 2;
    state.events.push({ type: 'constructionBegan', buildingType: 'wall', faction, x, y });
  }
  return walls;
}
