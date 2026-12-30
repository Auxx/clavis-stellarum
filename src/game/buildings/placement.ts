import type { Faction } from '../faction';
import { type TileRect, tilesOfRect } from '../map/map-checks';
import { inBounds, type TilePosition, tileAt, tileIndex, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { type BuildingType, VALUES } from '../values';
import { isRevealed } from '../vision';
import { type Building, footprintOf } from './building';
import { buildingsOf } from './queries';
import { isOnRuin } from './ruins';
import { cutsOffTooMuch } from './push-aside';

/** Why a place is refused. */
export type PlaceReason =
  /** Rock, another building or the edge of the map is in the way. */
  | 'occupied'
  /**
   * The wrong kind of ground: ice, substrate, shelter, a nest or the fuel deposit. For a water pump anything
   * but ice, and for a fuel rig anything but the deposit. For every building, the ruin of a head office.
   */
  | 'terrain'
  | 'notRevealed'
  /** Too far from every camp centre of the player. */
  | 'outOfArea'
  /** It would close the last way between two parts of the map (AC-BLD-002.10). */
  | 'cutsMap';

/** Whether a building may stand at a place, and what is in the way. */
export interface PlaceCheck {
  allowed: boolean;
  /** The tiles to show as not allowed, which are all of its tiles if it is the place as a whole. */
  blocked: TilePosition[];
  reason: PlaceReason | null;
  /** The camp centre the building would belong to, or null if it isn't allowed. */
  campId: number | null;
}

/**
 * Whether a faction may place a building with its top-left tile at a position: on free,
 * revealed ground within 8 tiles of the edge of one of its finished camp centres, a water
 * pump on ice only, a fuel rig on the fuel deposit only but however far from the camp centre
 * (AC-BLD-010.2), and not where it would close the last way between two parts of the map
 * (AC-BLD-002.3, 002.10). Doesn't ask whether the building is available or paid for.
 *
 * It is cheap enough to ask every frame while the player drags a building: the search of
 * the map is kept until the place or the blocked tiles change.
 */
export function canPlace(
  state: MissionState,
  faction: Faction,
  type: BuildingType,
  tileX: number,
  tileY: number,
): PlaceCheck {
  const footprint = footprintOf({ type, x: tileX, y: tileY });
  const tiles = tilesOfRect(footprint);
  const camps = finishedCamps(state, faction);

  const reasons = new Map<TilePosition, PlaceReason>();
  for (const tile of tiles) {
    const reason =
      groundReason(state, faction, type, tile) ??
      (camps.some((camp) => reaches(state, camp, type, { ...tile, width: 1, height: 1 }))
        ? null
        : 'outOfArea');
    if (reason) reasons.set(tile, reason);
  }
  if (reasons.size > 0) {
    const reason = worstReason(reasons.values());
    return { allowed: false, blocked: [...reasons.keys()], reason, campId: null };
  }

  // Every tile is in some area, but the building belongs to one camp centre, which must hold it all.
  const holder = holderOf(state, camps, type, footprint);
  if (!holder) return { allowed: false, blocked: tiles, reason: 'outOfArea', campId: null };

  if (cutsOffTooMuch(state.blocked, [footprint], VALUES.construction.maxPocket)) {
    return { allowed: false, blocked: tiles, reason: 'cutsMap', campId: null };
  }
  return { allowed: true, blocked: [], reason: null, campId: holder.id };
}

/** Why a line of walls is refused: as for a place, or because it is no line. */
export type LineReason = PlaceReason | 'notALine';

/** Whether a line of walls may be placed, and which of its tiles get one. */
export interface LineCheck {
  /** The tiles that get a wall, in order from the first end of the line. */
  tiles: TilePosition[];
  /**
   * The tiles of the line that get none, in the same order. All of them if the line is
   * refused as a whole, and none if it is no line.
   */
  blocked: TilePosition[];
  /** Null if at least one wall may be placed. */
  reason: LineReason | null;
  /** The camp centre the walls would belong to, or null if there are none. */
  campId: number | null;
}

/**
 * Whether a faction may place a straight line of up to `maxWallLine` walls from one end to
 * the other (AC-BLD-006.1, 006.2, 006.5). Tiles where no wall can stand, as `canPlace` asks
 * for a wall, are left out, and so are those that the camp centre of the first wall doesn't
 * hold, because a line belongs to one camp centre. The line as a whole may not close the last
 * way between two parts of the map, so ten walls can't do what one couldn't.
 *
 * Costs about as much as `canPlace` for a building: one search of the map, kept until the
 * line or the blocked tiles change.
 */
export function canPlaceLine(
  state: MissionState,
  faction: Faction,
  from: TilePosition,
  to: TilePosition,
): LineCheck {
  const line = lineBetween(from, to);
  if (!line) return { tiles: [], blocked: [], reason: 'notALine', campId: null };
  const camps = finishedCamps(state, faction);

  const reasons: PlaceReason[] = [];
  const open: TilePosition[] = [];
  for (const tile of line) {
    const reason =
      groundReason(state, faction, 'wall', tile) ??
      (camps.some((camp) => areaHolds(camp, { ...tile, width: 1, height: 1 }))
        ? null
        : 'outOfArea');
    if (reason) reasons.push(reason);
    else open.push(tile);
  }
  const first = open[0];
  if (!first) return { tiles: [], blocked: line, reason: worstReason(reasons), campId: null };

  const holder = holderOf(state, camps, 'wall', {
    ...first,
    width: 1,
    height: 1,
  }) as Building;
  const tiles = open.filter((tile) => areaHolds(holder, { ...tile, width: 1, height: 1 }));
  const places = tiles.map(({ x, y }) => ({ x, y, width: 1, height: 1 }));
  if (cutsOffTooMuch(state.blocked, places, VALUES.construction.maxPocket)) {
    return { tiles: [], blocked: line, reason: 'cutsMap', campId: null };
  }
  const left = new Set(tiles);
  return {
    tiles,
    blocked: line.filter((tile) => !left.has(tile)),
    reason: null,
    campId: holder.id,
  };
}

/**
 * The tiles of a straight line across or down from one end to the other, in that order, or
 * undefined if it is no such line of 1 to `maxWallLine` whole tiles. A command may carry
 * anything, so this looks before it makes any list.
 */
function lineBetween(from: TilePosition, to: TilePosition): TilePosition[] | undefined {
  if (![from.x, from.y, to.x, to.y].every(Number.isInteger)) return undefined;
  if (from.x !== to.x && from.y !== to.y) return undefined;
  const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + 1;
  if (length > VALUES.construction.maxWallLine) return undefined;
  const stepX = Math.sign(to.x - from.x);
  const stepY = Math.sign(to.y - from.y);
  return Array.from({ length }, (_, i) => ({ x: from.x + i * stepX, y: from.y + i * stepY }));
}

/** The most important of the reasons that places are refused, which is what the player is told. */
function worstReason(reasons: Iterable<PlaceReason>): PlaceReason {
  const all = new Set(reasons);
  return (['notRevealed', 'occupied', 'terrain', 'outOfArea'] as const).find((reason) =>
    all.has(reason),
  ) as PlaceReason;
}

/**
 * The tiles that a building of a type can cover: those of every place where the ground is right
 * and that belongs to a camp centre for which `counts` is true. Row by row, each tile once.
 *
 * Unlike `canPlace`, it doesn't ask whether a place would close the last way between two parts
 * of the map, because that takes a search of the map for each place (D-22.9).
 */
export function placeableTiles(
  state: MissionState,
  faction: Faction,
  type: BuildingType,
  counts: (campId: number) => boolean = () => true,
): TilePosition[] {
  const camps = finishedCamps(state, faction);
  const { map } = state;
  const { width, height } = VALUES.buildings[type].size;
  /** Asked once for each tile, because every tile is in several places. */
  const known = new Map<number, boolean>();
  const isOpen = (x: number, y: number) => {
    if (!inBounds(map, x, y)) return false;
    const index = tileIndex(map, x, y);
    let open = known.get(index);
    if (open === undefined) {
      open = groundReason(state, faction, type, { x, y }) === null;
      known.set(index, open);
    }
    return open;
  };
  const isOpenPlace = (left: number, top: number) => {
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) if (!isOpen(x, y)) return false;
    }
    return true;
  };

  const covered = new Set<number>();
  for (const camp of camps) {
    if (!counts(camp.id)) continue;
    const area = reachOf(state, camp, type);
    for (let y = area.y; y <= area.y + area.height - height; y++) {
      for (let x = area.x; x <= area.x + area.width - width; x++) {
        if (!isOpenPlace(x, y)) continue;
        const place = { x, y, width, height };
        // Where areas overlap, a place belongs to one camp centre, as in `canPlace`.
        if (holderOf(state, camps, type, place) !== camp) continue;
        for (const tile of tilesOfRect(place)) covered.add(tileIndex(map, tile.x, tile.y));
      }
    }
  }
  return [...covered]
    .sort((a, b) => a - b)
    .map((index) => ({ x: index % map.width, y: Math.floor(index / map.width) }));
}

/** The camp centres that a faction can construct at, oldest first. */
function finishedCamps(state: MissionState, faction: Faction): Building[] {
  return buildingsOf(state, faction, 'campCentre').filter(({ finished }) => finished);
}

/** What is wrong with a tile for a building, wherever the camp centres are, or null. */
function groundReason(
  state: MissionState,
  faction: Faction,
  type: BuildingType,
  tile: TilePosition,
): PlaceReason | null {
  const { x, y } = tile;
  // First, so that the reason doesn't tell what stands where the player hasn't looked.
  if (inBounds(state.map, x, y) && !isRevealed(state, faction, tile)) return 'notRevealed';
  if (isBlocked(state.blocked, x, y)) return 'occupied';
  if (isOnRuin(state, x, y)) return 'terrain';
  return tileAt(state.map, x, y) === groundFor(type) ? null : 'terrain';
}

/** The kind of ground that a building of a type stands on. */
function groundFor(type: BuildingType): TileKind {
  if (type === 'waterPump') return TileKind.Ice;
  return type === 'fuelRig' ? TileKind.FuelDeposit : TileKind.Ground;
}

/** The tiles round a camp centre where it allows construction, which can reach off the map. */
export function areaOf(camp: Pick<Building, 'type' | 'x' | 'y'>): TileRect {
  const { x, y, width, height } = footprintOf(camp);
  const { range } = VALUES.construction;
  return { x: x - range, y: y - range, width: width + 2 * range, height: height + 2 * range };
}

/** Where a camp centre can construct a building of a type: a fuel rig anywhere, and all else in its area. */
function reachOf({ map }: MissionState, camp: Building, type: BuildingType): TileRect {
  return type === 'fuelRig' ? { x: 0, y: 0, width: map.width, height: map.height } : areaOf(camp);
}

function reaches(
  state: MissionState,
  camp: Building,
  type: BuildingType,
  place: TileRect,
): boolean {
  return holds(reachOf(state, camp, type), place);
}

/** Whether all of a rectangle is in the area of a camp centre. */
function areaHolds(camp: Building, rect: TileRect): boolean {
  return holds(areaOf(camp), rect);
}

function holds(area: TileRect, rect: TileRect): boolean {
  return (
    rect.x >= area.x &&
    rect.y >= area.y &&
    rect.x + rect.width <= area.x + area.width &&
    rect.y + rect.height <= area.y + area.height
  );
}

/** The nearest camp centre that can construct at a whole place, the first of them if several are. */
function holderOf(
  state: MissionState,
  camps: readonly Building[],
  type: BuildingType,
  place: TileRect,
): Building | undefined {
  let holder: Building | undefined;
  let holderDistance = Infinity;
  for (const camp of camps) {
    if (!reaches(state, camp, type, place)) continue;
    const distance = distanceBetween(footprintOf(camp), place);
    if (distance < holderDistance) {
      holder = camp;
      holderDistance = distance;
    }
  }
  return holder;
}

/** Distance in tiles, in diagonal steps, between the nearest tiles of two rectangles. */
function distanceBetween(a: TileRect, b: TileRect): number {
  const dx = Math.max(a.x - (b.x + b.width - 1), 0, b.x - (a.x + a.width - 1));
  const dy = Math.max(a.y - (b.y + b.height - 1), 0, b.y - (a.y + a.height - 1));
  return Math.max(dx, dy);
}
