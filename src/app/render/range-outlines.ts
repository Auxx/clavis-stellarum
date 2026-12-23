import type { Building } from '../../game/buildings/building';
import { weaponOf } from '../../game/combat/weapons';
import type { Unit } from '../../game/units/unit';
import { VALUES, type WeaponType } from '../../game/values';
import type { Camera, Viewport } from './camera';
import { blend } from './interpolate';
import { RANGE_INK } from './palette';

/** In CSS pixels, so that a gap stays between the two outlines where the ranges are the same. */
const LINE_WIDTH = 1.5;
/** How much smaller the red outline is than the range, in CSS pixels (AC-APP-006.3). */
const REACH_INSET = 2;

/**
 * Outlines how far each selected unit and building sees, in green, and reaches, in red
 * (AC-APP-006.3). The lines have no dark line under them, which would fill the gap between
 * the two. Nothing is allocated for each unit, because this runs in every frame. Leaves the
 * transform changed.
 */
export function drawRangeOutlines(
  context: CanvasRenderingContext2D,
  units: readonly Unit[],
  buildings: readonly Building[],
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  const { centre, zoom, viewport } = camera;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.lineWidth = LINE_WIDTH;
  for (const unit of units) {
    if (!selected.has(unit.id)) continue;
    const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom + viewport.width / 2;
    const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom + viewport.height / 2;
    const vision = VALUES.units[unit.type].vision * zoom;
    strokeCircle(context, viewport, x, y, vision, RANGE_INK.sight);
    const weapon = weaponOf(unit.type);
    if (weapon === null) continue;
    strokeCircle(context, viewport, x, y, reachOf(weapon, zoom), RANGE_INK.reach);
  }
  for (const building of buildings) {
    if (!selected.has(building.id)) continue;
    const { type } = building;
    // Not through `footprintOf`, which allocates.
    const { width, height } = VALUES.buildings[type].size;
    const left = (building.x - centre.x) * zoom + viewport.width / 2;
    const top = (building.y - centre.y) * zoom + viewport.height / 2;
    // A building sees from its nearest edge.
    const vision = VALUES.buildings[type].vision * zoom;
    const right = left + width * zoom;
    const bottom = top + height * zoom;
    if (reachesScreen(viewport, left - vision, top - vision, right + vision, bottom + vision)) {
      context.beginPath();
      context.roundRect(
        left - vision,
        top - vision,
        width * zoom + vision * 2,
        height * zoom + vision * 2,
        vision,
      );
      context.strokeStyle = RANGE_INK.sight;
      context.stroke();
    }
    // A gun turret fires from its middle, and not while it is still rising (D-27.2).
    if (type !== 'gunTurret' || !building.finished) continue;
    const x = left + (width * zoom) / 2;
    const y = top + (height * zoom) / 2;
    strokeCircle(context, viewport, x, y, reachOf('gunTurret', zoom), RANGE_INK.reach);
  }
}

/** The radius of the red outline, in CSS pixels. The one place where the outlines read a range. */
function reachOf(weapon: WeaponType, zoom: number): number {
  return Math.max(VALUES.weapons[weapon].range * zoom - REACH_INSET, 0);
}

/** Whether a box in CSS pixels has any part on the screen. */
function reachesScreen(
  { width, height }: Viewport,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  return left <= width && top <= height && right >= 0 && bottom >= 0;
}

/** Draws a circle, unless all of it is off the screen. */
function strokeCircle(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  x: number,
  y: number,
  radius: number,
  ink: string,
): void {
  if (!reachesScreen(viewport, x - radius, y - radius, x + radius, y + radius)) return;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.strokeStyle = ink;
  context.stroke();
}
