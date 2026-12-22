import type { Unit } from '../../game/units/unit';
import { UNIT_RADIUS } from '../../game/units/unit-sizes';
import { type UnitType, VALUES } from '../../game/values';
import type { Camera } from './camera';
import { blend } from './interpolate';
import { INTERFACE_INK } from './palette';
import { MARK_HEIGHT } from './unit-sprites';

/**
 * The radius of the ring, in tiles. It clears the corners of a vehicle's hull whichever
 * way that faces, because the sprite would otherwise cover it. _(My call.)_
 */
export const RING_RADIUS: Record<UnitType, number> = {
  rifleInfantry: 0.65,
  rocketInfantry: 0.65,
  mainTank: 0.8,
  harvester: 0.95,
  mobileCamp: 1.1,
};
/** Sizes in CSS pixels, so that a bar is as easy to read at every zoom. */
const BAR_MIN_WIDTH = 20;
const BAR_MAX_WIDTH = 48;
const BAR_HEIGHT = 4;
/** The gap between the top of a unit and its bar. */
const BAR_GAP = 4;
/** A unit this far outside the screen, in tiles, can't have a mark that reaches in. */
const REACH = 2.5;

/**
 * The marks of selected units are drawn in two steps, so that a ring can go under the
 * units and a health bar over them. Neither allocates anything for each unit, because
 * this runs in every frame.
 */

/** Draws a ring on the ground under each selected unit (AC-CTL-001.7). Leaves the transform changed. */
export function drawSelectionRings(
  context: CanvasRenderingContext2D,
  units: readonly Unit[],
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  const { centre, zoom, viewport } = camera;
  for (const unit of units) {
    if (!selected.has(unit.id)) continue;
    const x = blend(unit.prevX, unit.x, alpha);
    const y = blend(unit.prevY, unit.y, alpha);
    if (!isNear(camera, x, y)) continue;
    const screenX = (x - centre.x) * zoom + viewport.width / 2;
    const screenY = (y - centre.y) * zoom + viewport.height / 2;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, screenX * pixelRatio, screenY * pixelRatio);
    context.beginPath();
    context.arc(0, 0, RING_RADIUS[unit.type] * zoom, 0, Math.PI * 2);
    // Dark under light, so that it shows on light ground and dark ground alike.
    context.strokeStyle = INTERFACE_INK.under;
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = INTERFACE_INK.select;
    context.lineWidth = 2;
    context.stroke();
  }
}

/** Draws the health of each selected unit above it (AC-CTL-001.7). Leaves the transform changed. */
export function drawHealthBars(
  context: CanvasRenderingContext2D,
  units: readonly Unit[],
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  const { centre, zoom, viewport } = camera;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const unit of units) {
    if (!selected.has(unit.id)) continue;
    const x = blend(unit.prevX, unit.x, alpha);
    const y = blend(unit.prevY, unit.y, alpha);
    if (!isNear(camera, x, y)) continue;
    const width = Math.min(
      Math.max(2 * UNIT_RADIUS[unit.type] * zoom, BAR_MIN_WIDTH),
      BAR_MAX_WIDTH,
    );
    const left = (x - centre.x) * zoom + viewport.width / 2 - width / 2;
    const top =
      (y - centre.y) * zoom +
      viewport.height / 2 -
      MARK_HEIGHT[unit.type] * zoom -
      BAR_GAP -
      BAR_HEIGHT;
    const share = Math.min(Math.max(unit.health / VALUES.units[unit.type].health, 0), 1);
    context.fillStyle = INTERFACE_INK.under;
    context.fillRect(left, top, width, BAR_HEIGHT);
    context.fillStyle = healthInk(share);
    context.fillRect(left, top, width * share, BAR_HEIGHT);
  }
}

/** Green while healthy, then amber, then red. */
function healthInk(share: number): string {
  if (share > 0.5) return INTERFACE_INK.healthGood;
  return share > 0.25 ? INTERFACE_INK.healthHurt : INTERFACE_INK.healthBad;
}

function isNear({ centre, zoom, viewport }: Camera, x: number, y: number): boolean {
  return (
    Math.abs(x - centre.x) <= viewport.width / 2 / zoom + REACH &&
    Math.abs(y - centre.y) <= viewport.height / 2 / zoom + REACH
  );
}
