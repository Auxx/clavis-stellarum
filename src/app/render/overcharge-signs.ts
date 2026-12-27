import type { Faction } from '../../game/faction';
import { isHelpedByOvercharge, isOvercharged } from '../../game/economy/overcharge';
import type { MissionState } from '../../game/mission';
import { VALUES } from '../../game/values';
import { busySignSize } from './busy-signs';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/** How far the sign stands in from the corner, in CSS pixels. */
const SIGN_INSET = 2;
/** The two arrowheads, one above the other: the height of each tip, as a share of the radius. */
const TIPS = [-0.5, 0.02] as const;

/**
 * Draws two arrowheads that point up, in the upper left corner of each building that an overcharge
 * of the faction helps (AC-BLD-008.5). The corner on the right is that of a busy building.
 * Allocates nothing. Leaves the transform changed.
 */
export function drawOverchargeSigns(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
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
}
