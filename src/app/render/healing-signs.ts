import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { canSee } from '../../game/vision';
import type { Camera } from './camera';
import { blend } from './interpolate';
import { INTERFACE_INK } from './palette';
import { BAR_HEIGHT, unitBarRise, unitBarWidth } from './selection-marks';

/** How wide the sign is, in CSS pixels, so that it is as easy to see at every zoom. */
export const HEALING_SIGN_SIZE = 14;
/** Between the sign and the unit's health bar, in CSS pixels. */
const SIGN_GAP = 2;
/** How far the arms of the plus reach and how thick they are, as shares of the disc's radius. */
const ARM = 0.68;
const HALF = 0.24;
/** The corners of the plus, in turn. */
const PLUS: readonly (readonly [number, number])[] = [
  [-HALF, -ARM],
  [HALF, -ARM],
  [HALF, -HALF],
  [ARM, -HALF],
  [ARM, HALF],
  [HALF, HALF],
  [HALF, ARM],
  [-HALF, ARM],
  [-HALF, HALF],
  [-ARM, HALF],
  [-ARM, -HALF],
  [-HALF, -HALF],
];

/** Draws a plus on a dark disc round the origin. */
function drawPlus(context: CanvasRenderingContext2D, radius: number): void {
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.busyDisc;
  context.fill();
  context.beginPath();
  for (let corner = 0; corner < PLUS.length; corner++) {
    const x = (PLUS[corner]?.[0] ?? 0) * radius;
    const y = (PLUS[corner]?.[1] ?? 0) * radius;
    if (corner === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fillStyle = INTERFACE_INK.healing;
  context.fill();
}

/**
 * Draws a sign beside the place of the health bar of each unit that is healing and that the faction
 * sees, or of each with the fog hidden (AC-UNT-013.2). It stands still, so it needs nothing for
 * less motion. Allocates nothing. Leaves the transform changed.
 */
export function drawHealingSigns(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden: boolean,
): void {
  const radius = HEALING_SIGN_SIZE / 2;
  for (const unit of state.units) {
    if (!unit.living?.healing || (!fogHidden && !canSee(state, faction, unit))) continue;
    const x =
      (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom +
      viewport.width / 2 +
      unitBarWidth(unit.type, zoom) / 2 +
      SIGN_GAP +
      radius;
    const y =
      (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom +
      viewport.height / 2 -
      unitBarRise(unit.type, zoom) +
      BAR_HEIGHT / 2;
    if (x + radius < 0 || x - radius > viewport.width) continue;
    if (y + radius < 0 || y - radius > viewport.height) continue;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, x * pixelRatio, y * pixelRatio);
    drawPlus(context, radius);
  }
}
