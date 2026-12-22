import { checkDeploy } from '../../game/buildings/deploy';
import type { MissionState } from '../../game/mission';
import { VALUES } from '../../game/values';
import type { FootprintOverlay } from '../render/footprint-overlay';

/** Where the player is in deploying a mobile camp. */
export type DeployStage = 'none' | 'available' | 'previewing';

/** What the player sees before confirming a deployment. */
export interface DeployPreview {
  overlay: FootprintOverlay;
  /** Whether the camp centre fits. */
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
