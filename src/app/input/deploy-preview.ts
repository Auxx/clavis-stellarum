import { checkDeploy } from '../../game/buildings/deploy';
import type { MissionState } from '../../game/mission';
import { checkMechs } from '../../game/units/mech';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import type { FootprintOverlay } from '../render/footprint-overlay';

/** Where the player is in deploying a mobile camp or mechs. */
export type DeployStage = 'none' | 'available' | 'previewing';

/** What the player sees before confirming a deployment. */
export interface DeployPreview {
  overlay: FootprintOverlay;
  /** Whether the camp centre fits, or at least one of the mechs can deploy. */
  fits: boolean;
}

/**
 * The space a mobile camp's camp centre would take and the area round it where it allows
 * construction, within the map (AC-BLD-001.1). Nothing for a unit that is gone or is no
 * mobile camp. Read from the mission each time, so it follows the camp.
 */
export function deployPreviewOf(state: MissionState, unitId: number): DeployPreview | undefined {
  const check = checkDeploy(state, unitId);
  if (!check) return undefined;
  const { footprint, blocked, cutsMap, fits } = check;
  const { range } = VALUES.construction;
  const left = Math.max(footprint.x - range, 0);
  const top = Math.max(footprint.y - range, 0);
  const right = Math.min(footprint.x + footprint.width + range, state.map.width);
  const bottom = Math.min(footprint.y + footprint.height + range, state.map.height);
  const tiles: { x: number; y: number; allowed: boolean }[] = [];
  for (let y = footprint.y; y < footprint.y + footprint.height; y++) {
    for (let x = footprint.x; x < footprint.x + footprint.width; x++) {
      // Cutting the map in two is wrong with the place as a whole (AC-BLD-002.10).
      const allowed = !cutsMap && !blocked.some((tile) => tile.x === x && tile.y === y);
      tiles.push({ x, y, allowed });
    }
  }
  return {
    overlay: { tiles, area: { x: left, y: top, width: right - left, height: bottom - top } },
    fits,
  };
}

/** The tile that each mech would take, which may be allowed for some of them only (AC-UNT-011.2, 011.3). */
export function mechPreviewOf(state: MissionState, mechs: readonly Unit[]): DeployPreview {
  const places = checkMechs(state, mechs);
  const tiles = places.map(({ tile: { x, y }, fits }) => ({ x, y, allowed: fits }));
  return {
    overlay: { tiles, area: undefined, apart: true },
    fits: places.some(({ fits }) => fits),
  };
}
