import { buildingHealthOf, constructionTicksOf, type WithBonuses } from '../bonuses';
import type { Faction } from '../faction';
import { type TileRect, tilesOfRect } from '../map/map-checks';
import { type BlockedGrid, blockRect, isBlocked } from '../path/blocked-grid';
import type { Point } from '../units/unit';
import { type BuildingType, type UnitType, VALUES } from '../values';

/** What a barracks or vehicle factory is making (REQ-BLD-003). */
export interface Production {
  /** The units to make, the one in progress first. Lost with the building. */
  queue: UnitType[];
  /** How far along the first unit is, in ticks at full speed. */
  progress: number;
  /** Where finished units gather, in tiles, or null for just outside the exit. */
  rally: Point | null;
}

/** A mission building. Plain data (A-1.13). */
export interface Building {
  /** Never the same as that of a unit. */
  id: number;
  type: BuildingType;
  faction: Faction;
  /** Its top-left tile. */
  x: number;
  y: number;
  health: number;
  /** For how many ticks it has been rising. It is done after its build time. */
  builtTicks: number;
  /** An unfinished building takes up its tiles and can be damaged, but does nothing. */
  finished: boolean;
  /**
   * The camp centre that is constructing it. Left out for buildings that don't come from
   * construction, such as the camp centre itself. It stops rising when the camp centre is gone.
   */
  campId?: number;
  /** The first tick on which a gun turret's weapon can fire again; 0 when it is loaded. */
  nextShotTick: number;
  /** The first tick on which damage can raise an "under attack" event again. */
  nextAlertTick: number;
  /** Whether a survey rig drills now, which its script says. Left out for other buildings. */
  drilling?: boolean;
  /** How much spare fuel a capacitor bank holds (AC-BLD-008.2). Left out until it gets some. */
  charge?: number;
  /** The queue of a production building. Made when the first unit is queued. */
  production?: Production;
}

/** The part of the mission state that placing a building changes. */
export interface BuildingStore extends WithBonuses {
  buildings: Building[];
  /** The id the next unit or building gets. Ids are never reused. */
  nextId: number;
  /** The tiles units can't enter. */
  blocked: BlockedGrid;
}

/**
 * Adds a building at full health with its top-left tile at a position, blocks its
 * tiles and returns it. Whether it may go there is for the caller to check; a place
 * on rock, on another building or off the map is an error, because destroying the
 * building would then free tiles that aren't its own.
 */
export function placeBuilding(
  state: BuildingStore,
  type: BuildingType,
  faction: Faction,
  tileX: number,
  tileY: number,
  { finished, campId }: { finished: boolean; campId?: number },
): Building {
  const building: Building = {
    id: state.nextId,
    type,
    faction,
    x: tileX,
    y: tileY,
    health: buildingHealthOf(state, type, faction),
    builtTicks: finished ? constructionTicksOf(state, type, faction) : 0,
    finished,
    nextShotTick: 0,
    nextAlertTick: 0,
    ...(campId === undefined ? {} : { campId }),
  };
  const footprint = footprintOf(building);
  if (tilesOfRect(footprint).some(({ x, y }) => isBlocked(state.blocked, x, y))) {
    throw new Error(`A ${type} doesn't fit at ${tileX}, ${tileY}`);
  }
  state.nextId++;
  state.buildings.push(building);
  blockRect(state.blocked, footprint);
  return building;
}

/** The tiles a building takes up. */
export function footprintOf({ type, x, y }: Pick<Building, 'type' | 'x' | 'y'>): TileRect {
  const { width, height } = VALUES.buildings[type].size;
  return { x, y, width, height };
}

/** The share of its full health that a building has left. */
export function healthLeft(
  state: WithBonuses,
  { type, faction, health }: Pick<Building, 'type' | 'faction' | 'health'>,
): number {
  return health / buildingHealthOf(state, type, faction);
}

/** The middle of a building, in tiles. */
export function middleOf(building: Pick<Building, 'type' | 'x' | 'y'>): Point {
  const { x, y, width, height } = footprintOf(building);
  return { x: x + width / 2, y: y + height / 2 };
}

/** How far a point is from the nearest edge of a building, in tiles. 0 inside it. */
export function distanceToBuilding(
  building: Pick<Building, 'type' | 'x' | 'y'>,
  point: Point,
): number {
  // Without `footprintOf`, because units looking for a target call this many times a tick.
  const { x, y } = building;
  const { width, height } = VALUES.buildings[building.type].size;
  const dx = Math.max(x - point.x, 0, point.x - (x + width));
  const dy = Math.max(y - point.y, 0, point.y - (y + height));
  return Math.hypot(dx, dy);
}
