import type { Faction } from '../faction';
import { type TileRect, tilesOfRect } from '../map/map-checks';
import { inBounds, type TilePosition, tileAt, tileIndex, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { type BuildingType, VALUES } from '../values';
import { isRevealed } from '../vision';
import { type Building, footprintOf } from './building';
import { buildingsOf } from './queries';
import { cutsOffTooMuch } from './push-aside';

/** Why a place is refused. */
export type PlaceReason =
  /** Rock, another building or the edge of the map is in the way. */
  | 'occupied'
  /** The wrong kind of ground: ice, substrate, shelter or a nest, or for a water pump anything but ice. */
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
 * pump on ice only, and not where it would close the last way between two parts of the
 * map (AC-BLD-002.3, 002.10). Doesn't ask whether the building is available or paid for.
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
      (camps.some((camp) => areaHolds(camp, { ...tile, width: 1, height: 1 }))
        ? null
        : 'outOfArea');
    if (reason) reasons.set(tile, reason);
  }
  if (reasons.size > 0) {
    const worst = (['notRevealed', 'occupied', 'terrain', 'outOfArea'] as const).find((reason) =>
      [...reasons.values()].includes(reason),
    ) as PlaceReason;
    return { allowed: false, blocked: [...reasons.keys()], reason: worst, campId: null };
  }

  // Every tile is in some area, but the building belongs to one camp centre, which must hold it all.
  const holder = holderOf(camps, footprint);
  if (!holder) return { allowed: false, blocked: tiles, reason: 'outOfArea', campId: null };

  if (cutsOffTooMuch(state.blocked, footprint, VALUES.construction.maxPocket)) {
    return { allowed: false, blocked: tiles, reason: 'cutsMap', campId: null };
  }
  return { allowed: true, blocked: [], reason: null, campId: holder.id };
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
    const area = areaOf(camp);
    for (let y = area.y; y <= area.y + area.height - height; y++) {
      for (let x = area.x; x <= area.x + area.width - width; x++) {
        if (!isOpenPlace(x, y)) continue;
        const place = { x, y, width, height };
        // Where areas overlap, a place belongs to one camp centre, as in `canPlace`.
        if (holderOf(camps, place) !== camp) continue;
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
  const wanted = type === 'waterPump' ? TileKind.Ice : TileKind.Ground;
  return tileAt(state.map, x, y) === wanted ? null : 'terrain';
}

/** The tiles round a camp centre where it allows construction, which can reach off the map. */
function areaOf(camp: Building): TileRect {
  const { x, y, width, height } = footprintOf(camp);
  const { range } = VALUES.construction;
  return { x: x - range, y: y - range, width: width + 2 * range, height: height + 2 * range };
}

/** Whether all of a rectangle is in the area of a camp centre. */
function areaHolds(camp: Building, rect: TileRect): boolean {
  const area = areaOf(camp);
  return (
    rect.x >= area.x &&
    rect.y >= area.y &&
    rect.x + rect.width <= area.x + area.width &&
    rect.y + rect.height <= area.y + area.height
  );
}

/** The nearest camp centre whose area holds a whole place, the first of them if several are. */
function holderOf(camps: readonly Building[], place: TileRect): Building | undefined {
  let holder: Building | undefined;
  let holderDistance = Infinity;
  for (const camp of camps) {
    if (!areaHolds(camp, place)) continue;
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
