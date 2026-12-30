import type { Ruin } from '../../game/buildings/ruins';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { PALETTE } from './palette';

/** The pieces of rubble of a ruin: x, y and radius, as shares of its width and height. */
const RUBBLE = [
  [0.22, 0.26, 0.13],
  [0.66, 0.18, 0.09],
  [0.48, 0.52, 0.17],
  [0.8, 0.6, 0.12],
  [0.28, 0.76, 0.1],
  [0.62, 0.82, 0.08],
] as const;

/**
 * Draws a dark patch of rubble on the ground for each ruin on screen (AC-BLD-011.4). Leaves the
 * transform changed. It is called every frame, and allocates nothing.
 */
export function drawRuinMarks(
  context: CanvasRenderingContext2D,
  ruins: readonly Ruin[],
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  for (const ruin of ruins) {
    const { width, height } = VALUES.buildings[ruin.type].size;
    const left = (ruin.x - centre.x) * zoom + viewport.width / 2;
    const top = (ruin.y - centre.y) * zoom + viewport.height / 2;
    if (left > viewport.width || top > viewport.height) continue;
    if (left + width * zoom < 0 || top + height * zoom < 0) continue;
    // One unit is a tile, from the top-left corner of the ruin.
    const scale = zoom * pixelRatio;
    context.setTransform(scale, 0, 0, scale, left * pixelRatio, top * pixelRatio);
    context.fillStyle = PALETTE.ruinGround;
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.ruinRubble;
    for (const [x, y, radius] of RUBBLE) {
      context.beginPath();
      context.arc(x * width, y * height, radius * width, 0, Math.PI * 2);
      context.fill();
    }
  }
}
