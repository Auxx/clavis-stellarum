import { type TileRect, rectCentredOn, tilesOfRect } from '../map/map-checks';
import { type TilePosition, tileAt, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { type FactionUnit, settle } from '../units/unit';
import { VALUES } from '../values';
import { middleOf, placeBuilding } from './building';
import { cutsOffTooMuch, pushAside } from './push-aside';
import { isOnRuin } from './ruins';

/** Where a mobile camp would deploy and what is in the way. */
export interface DeployCheck {
  /** The tiles the camp centre would take, centred on the tile the mobile camp stands on. */
  footprint: TileRect;
  /**
   * The tiles of the footprint that are rock, under a building, off the map, or ice, substrate,
   * a fuel deposit, shelter, a nest or the ruin of a head office, which a camp centre may not cover (D-18.8, D-19.3,
   * AC-MAP-004.2, AC-WLD-004.1, AC-BLD-011.4).
   */
  blocked: TilePosition[];
  /** Whether it would close the last way between two parts of the map (AC-BLD-002.10). */
  cutsMap: boolean;
  /** Whether the camp centre may deploy: nothing is in the way, and it doesn't cut the map. */
  fits: boolean;
}

/**
 * Where the camp centre of a mobile camp would stand, and which of its tiles are in the
 * way (AC-BLD-001.2, D-18.8). Units don't count, because they are moved aside (AC-BLD-002.8).
 * Nothing for a unit that is gone or is no mobile camp.
 */
export function checkDeploy(state: MissionState, unitId: number): DeployCheck | undefined {
  const camp = state.units.find(({ id }) => id === unitId);
  if (camp?.type !== 'mobileCamp') return undefined;
  const footprint = rectCentredOn(
    { x: Math.floor(camp.x), y: Math.floor(camp.y) },
    VALUES.buildings.campCentre.size,
  );
  const blocked = tilesOfRect(footprint).filter(
    ({ x, y }) =>
      isBlocked(state.blocked, x, y) ||
      tileAt(state.map, x, y) !== TileKind.Ground ||
      isOnRuin(state, x, y),
  );
  // Only worth searching the map for a camp centre that otherwise fits.
  const cutsMap =
    blocked.length === 0 &&
    cutsOffTooMuch(state.blocked, [footprint], VALUES.construction.maxPocket);
  return { footprint, blocked, cutsMap, fits: blocked.length === 0 && !cutsMap };
}

/**
 * Turns a mobile camp into a camp centre that is still rising, and moves units off its
 * tiles (AC-BLD-001.3). Does nothing if it doesn't fit. Says whether it deployed.
 */
export function deployCamp(state: MissionState, camp: FactionUnit): boolean {
  const check = checkDeploy(state, camp.id);
  if (!check?.fits) return false;
  state.units = state.units.filter((unit) => unit !== camp);
  // Nobody goes on attacking what is gone.
  for (const unit of state.units) {
    if (unit.order?.type === 'attack' && unit.order.targetId === camp.id) settle(unit);
    if (unit.targetId === camp.id) unit.targetId = null;
  }
  const { x, y } = check.footprint;
  const { faction } = camp;
  const centre = placeBuilding(state, 'campCentre', faction, x, y, { finished: false });
  pushAside(state, [check.footprint]);
  state.events.push({ type: 'deployed', faction, ...middleOf(centre) });
  return true;
}
