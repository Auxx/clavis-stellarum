import type { Point } from './camera';
import { INTERFACE_INK } from './palette';

/** A box between two opposite corners on the screen, in CSS pixels and in any order. */
export interface SelectionBox {
  from: Point;
  to: Point;
}

/** Draws the box that the player drags to select units. Leaves the transform changed. */
export function drawSelectionBox(
  context: CanvasRenderingContext2D,
  { from, to }: SelectionBox,
  pixelRatio: number,
): void {
  const x = Math.min(from.x, to.x);
  const y = Math.min(from.y, to.y);
  const width = Math.abs(from.x - to.x);
  const height = Math.abs(from.y - to.y);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.fillStyle = INTERFACE_INK.boxFill;
  context.fillRect(x, y, width, height);
  context.strokeStyle = INTERFACE_INK.boxEdge;
  context.lineWidth = 1.5;
  context.strokeRect(x, y, width, height);
}
