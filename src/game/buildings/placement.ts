import type { Faction } from '../faction';
import { distanceToRect, tilesOfRect } from '../map/map-checks';
import { type TilePosition, tileAt, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { type BuildingType, VALUES } from '../values';
import { footprintOf } from './building';
import { buildingsOf } from './queries';
import { cutsOffTooMuch } from './push-aside';

/** Why a place is refused. */
export type PlaceReason =
  /** Rock, another building or the edge of the map is in the way. */
  | 'occupied'
  /** The ground is the wrong kind: ice for anything but a water pump, or no ice for a pump. */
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
 * Whether a tile is revealed to a faction. Every tile is, until vision exists (#36),
 * which replaces this.
 */
// The parameters are for the version that looks at vision.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function isRevealed(_state: MissionState, _faction: Faction, _tile: TilePosition): boolean {
  return true;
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
  const camps = buildingsOf(state, faction, 'campCentre').filter(({ finished }) => finished);
  const wanted = type === 'waterPump' ? TileKind.Ice : TileKind.Ground;
  const inArea = (tile: TilePosition, camp: (typeof camps)[number]) =>
    distanceToRect(tile, footprintOf(camp)) <= VALUES.construction.range;

  const reasons = new Map<TilePosition, PlaceReason>();
  for (const tile of tiles) {
    if (isBlocked(state.blocked, tile.x, tile.y)) reasons.set(tile, 'occupied');
    else if (tileAt(state.map, tile.x, tile.y) !== wanted) reasons.set(tile, 'terrain');
    else if (!isRevealed(state, faction, tile)) reasons.set(tile, 'notRevealed');
    else if (!camps.some((camp) => inArea(tile, camp))) reasons.set(tile, 'outOfArea');
  }
  if (reasons.size > 0) {
    const worst = (['occupied', 'terrain', 'notRevealed', 'outOfArea'] as const).find((reason) =>
      [...reasons.values()].includes(reason),
    ) as PlaceReason;
    return { allowed: false, blocked: [...reasons.keys()], reason: worst, campId: null };
  }

  // Every tile is in some area, but the building belongs to one camp centre, which must hold it all.
  let holder: (typeof camps)[number] | undefined;
  let holderDistance = Infinity;
  for (const camp of camps) {
    if (!tiles.every((tile) => inArea(tile, camp))) continue;
    const distance = Math.min(...tiles.map((tile) => distanceToRect(tile, footprintOf(camp))));
    if (distance < holderDistance) {
      holder = camp;
      holderDistance = distance;
    }
  }
  if (!holder) return { allowed: false, blocked: tiles, reason: 'outOfArea', campId: null };

  if (cutsOffTooMuch(state.blocked, footprint, VALUES.construction.maxPocket)) {
    return { allowed: false, blocked: tiles, reason: 'cutsMap', campId: null };
  }
  return { allowed: true, blocked: [], reason: null, campId: holder.id };
}
