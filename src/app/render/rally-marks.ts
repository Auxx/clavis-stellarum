import type { Camera, Point } from './camera';
import { INTERFACE_INK } from './palette';

/** Sizes in CSS pixels, so that the flag is as easy to see at every zoom. */
const POLE_HEIGHT = 22;
const FLAG_WIDTH = 14;
const FLAG_HEIGHT = 10;
/** A point this far outside the screen, in CSS pixels, has no flag that reaches in. */
const REACH = 40;

/**
 * Draws a flag where the units of the selected production building gather (AC-BLD-003.5).
 * Its foot is on the point. Allocates nothing, because this runs in every frame. Leaves the
 * transform changed.
 */
export function drawRallyMark(
  context: CanvasRenderingContext2D,
  point: Point | undefined,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  if (!point) return;
  const screenX = (point.x - centre.x) * zoom + viewport.width / 2;
  const screenY = (point.y - centre.y) * zoom + viewport.height / 2;
  if (
    screenX < -REACH ||
    screenX > viewport.width + REACH ||
    screenY < -REACH ||
    screenY > viewport.height + REACH + POLE_HEIGHT
  ) {
    return;
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, screenX * pixelRatio, screenY * pixelRatio);
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(0, -POLE_HEIGHT);
  context.lineTo(FLAG_WIDTH, -POLE_HEIGHT + FLAG_HEIGHT / 2);
  context.lineTo(0, -POLE_HEIGHT + FLAG_HEIGHT);
  // Dark under light, so that it shows on light ground and dark ground alike.
  context.strokeStyle = INTERFACE_INK.under;
  context.lineWidth = 5;
  context.stroke();
  context.strokeStyle = INTERFACE_INK.select;
  context.lineWidth = 2.5;
  context.stroke();
  context.fillStyle = INTERFACE_INK.select;
  context.fill();
}
