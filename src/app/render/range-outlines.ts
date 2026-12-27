import { helpsUnits } from '../../game/buildings/broadcast-tower';
import type { Building } from '../../game/buildings/building';
import { helpsLiving } from '../../game/buildings/gene-clinic';
import { shortestRangeOf, type WeaponRanges, weaponOf } from '../../game/combat/weapons';
import { type FuelBalance, turretsActive } from '../../game/economy/fuel';
import type { Faction } from '../../game/faction';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { unitVision } from '../../game/vision';
import type { Camera, Viewport } from './camera';
import { blend } from './interpolate';
import { INTERFACE_INK, RANGE_INK } from './palette';
import { type ShownBuilding, shownFuel } from './remembered-buildings';

/** In CSS pixels, so that a gap stays between the two outlines where the ranges are the same. */
const LINE_WIDTH = 1.5;
/** How much smaller the red outline is than the range, in CSS pixels (AC-APP-006.3). */
const REACH_INSET = 2;

/**
 * Outlines how far each selected unit and building sees, in green, and reaches, in red
 * (AC-APP-006.3), with a second red line for how near artillery can fire. The lines have no dark line under them, which would fill the gap between
 * the two. Nothing is allocated for each unit, because this runs in every frame. Leaves the
 * transform changed.
 */
export function drawRangeOutlines(
  context: CanvasRenderingContext2D,
  units: readonly Unit[],
  buildings: readonly Building[],
  selected: ReadonlySet<number>,
  ranges: Readonly<WeaponRanges>,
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
    const vision = unitVision(unit) * zoom;
    strokeCircle(context, viewport, x, y, vision, RANGE_INK.sight);
    const weapon = weaponOf(unit);
    if (weapon === null) continue;
    strokeCircle(context, viewport, x, y, reachOf(ranges[weapon], zoom), RANGE_INK.reach);
    const shortest = shortestRangeOf(weapon) * zoom;
    if (shortest > 0) strokeCircle(context, viewport, x, y, shortest, RANGE_INK.reach);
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
    strokeCircle(context, viewport, x, y, reachOf(ranges.gunTurret, zoom), RANGE_INK.reach);
  }
}

/**
 * Outlines how far a selected broadcast tower of red helps red's units (AC-BLD-007.2), and a
 * selected gene clinic of green's its living units (AC-BLD-009.5), as far as the player knows. There
 * is none without fuel, or once the building was hijacked, because then it helps nobody
 * (AC-BLD-007.3, 007.4, 009.3, 009.4). `fuel` is what each faction has now. Leaves the transform
 * changed.
 */
export function drawSupportReach(
  context: CanvasRenderingContext2D,
  buildings: readonly ShownBuilding[],
  selected: ReadonlySet<number>,
  fuel: Readonly<Record<Faction, FuelBalance>>,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  for (const building of buildings) {
    if (!selected.has(building.id) || !building.finished) continue;
    const isTower = helpsUnits(building);
    if (!isTower && !helpsLiving(building)) continue;
    // Both work by the rule for gun turrets.
    if (!turretsActive(shownFuel(building, fuel[building.faction]))) continue;
    const { width, height } = VALUES.buildings[building.type].size;
    const reach = (isTower ? VALUES.broadcastTower.range : VALUES.geneClinic.reach) * zoom;
    const left = (building.x - centre.x) * zoom + viewport.width / 2 - reach;
    const top = (building.y - centre.y) * zoom + viewport.height / 2 - reach;
    const across = width * zoom + reach * 2;
    const down = height * zoom + reach * 2;
    if (!reachesScreen(viewport, left, top, left + across, top + down)) continue;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.beginPath();
    context.roundRect(left, top, across, down, reach);
    // Dark under light, so that it shows on light ground and dark ground alike.
    context.strokeStyle = INTERFACE_INK.under;
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = isTower ? INTERFACE_INK.towerReach : INTERFACE_INK.clinicReach;
    context.lineWidth = 2;
    context.stroke();
  }
}

/** The radius of the red outline for a range, in CSS pixels. */
function reachOf(range: number, zoom: number): number {
  return Math.max(range * zoom - REACH_INSET, 0);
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
