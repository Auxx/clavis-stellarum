import type { Faction } from '../../game/faction';
import { isHelpedByOvercharge, isOvercharged } from '../../game/economy/overcharge';
import type { MissionState } from '../../game/mission';
import { VALUES } from '../../game/values';
import { busySignSize } from './busy-signs';
import type { Camera } from './camera';
import { HEALING_SIGN_SIZE } from './healing-signs';
import { blend } from './interpolate';
import { INTERFACE_INK } from './palette';
import { BAR_HEIGHT, unitBarRise, unitBarWidth } from './selection-marks';

/** How far the sign stands in from the corner, in CSS pixels. */
const SIGN_INSET = 2;
/** The sign of a unit is as large as the one of healing, and stands as far from its bar. */
const UNIT_SIGN_RADIUS = HEALING_SIGN_SIZE / 2;
const BAR_GAP = 2;
/** The two arrowheads, one above the other: the height of each tip, as a share of the radius. */
const TIPS = [-0.5, 0.02] as const;

/**
 * Draws two arrowheads that point up, in the upper left corner of each building that an overcharge
 * of the faction helps (AC-BLD-008.5). The corner on the right is that of a busy building. A shield
 * carrier has them beside its health bar, where a unit that heals has its plus (AC-UNT-017.5).
 * Allocates nothing. Leaves the transform changed.
 */
export function drawOverchargeSigns(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (!isOvercharged(state, faction)) return;
  for (const building of state.buildings) {
    const { type, finished, health } = building;
    if (building.faction !== faction || !finished || health <= 0) continue;
    if (!isHelpedByOvercharge(type)) continue;
    const { width, height } = VALUES.buildings[type].size;
    const left = (building.x - centre.x) * zoom + viewport.width / 2;
    const top = (building.y - centre.y) * zoom + viewport.height / 2;
    if (left + width * zoom < 0 || left > viewport.width) continue;
    if (top + height * zoom < 0 || top > viewport.height) continue;
    const radius = busySignSize(zoom, Math.min(width, height)) / 2;
    const inset = Math.min(SIGN_INSET, radius / 2);
    const x = left + inset + radius;
    const y = top + inset + radius;
    drawSign(context, x, y, radius, pixelRatio);
  }
  for (const unit of state.units) {
    if (!unit.shield || unit.faction !== faction || unit.health <= 0) continue;
    const { type } = unit;
    const x =
      (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom +
      viewport.width / 2 +
      unitBarWidth(type, zoom) / 2 +
      BAR_GAP +
      UNIT_SIGN_RADIUS;
    const y =
      (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom +
      viewport.height / 2 -
      unitBarRise(type, zoom) +
      BAR_HEIGHT / 2;
    if (x + UNIT_SIGN_RADIUS < 0 || x - UNIT_SIGN_RADIUS > viewport.width) continue;
    if (y + UNIT_SIGN_RADIUS < 0 || y - UNIT_SIGN_RADIUS > viewport.height) continue;
    drawSign(context, x, y, UNIT_SIGN_RADIUS, pixelRatio);
  }
}

/** Draws the arrowheads on a dark disc round a place, in CSS pixels. */
function drawSign(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  pixelRatio: number,
): void {
  context.setTransform(pixelRatio, 0, 0, pixelRatio, x * pixelRatio, y * pixelRatio);
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.busyDisc;
  context.fill();
  context.beginPath();
  for (const tip of TIPS) {
    context.moveTo(-0.5 * radius, (tip + 0.46) * radius);
    context.lineTo(0, tip * radius);
    context.lineTo(0.5 * radius, (tip + 0.46) * radius);
  }
  context.strokeStyle = INTERFACE_INK.overcharge;
  context.lineWidth = Math.max(radius * 0.24, 1);
  context.stroke();
}
