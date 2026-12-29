import { buildingHealthOf, fullHealthOf, type WithBonuses } from '../../game/bonuses';
import { type Building, footprintOf, middleOf } from '../../game/buildings/building';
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
  scoutVehicle: 0.7,
  repairBot: 0.7,
  arcBot: 0.75,
  mech: 0.8,
  artillery: 0.85,
  nipper: 0.5,
  slab: 0.9,
  augmentedTrooper: 0.65,
  tamedBeast: 0.7,
  chimera: 1.3,
  shieldCarrier: 0.8,
  workers: 0.65,
};
/** Sizes in CSS pixels, so that a bar is as easy to read at every zoom. */
const BAR_MIN_WIDTH = 20;
const BAR_MAX_WIDTH = 48;
export const BAR_HEIGHT = 4;
/** A building's bar may be wider than a unit's, because its footprint is. */
const BUILDING_BAR_MAX_WIDTH = 72;
/** The gap between the top of a unit and its bar. */
const BAR_GAP = 4;
/** A unit or building this far outside the screen, in tiles, can't have a mark that reaches in. */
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

/** Draws the health of each selected unit above it (AC-CTL-001.7), but not of workers. Leaves the transform changed. */
export function drawHealthBars(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  units: readonly Unit[],
  selected: ReadonlySet<number>,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const unit of units) {
    // Nothing takes the health of workers (AC-UNT-018.1), and their sign stands there.
    if (!selected.has(unit.id) || unit.type === 'workers') continue;
    const x = blend(unit.prevX, unit.x, alpha);
    const y = blend(unit.prevY, unit.y, alpha);
    if (!isNear(camera, x, y)) continue;
    drawUnitBar(context, state, unit, camera, x, y);
  }
}

/** How wide a unit's bar is, in CSS pixels. */
export function unitBarWidth(type: UnitType, zoom: number): number {
  return Math.min(Math.max(2 * UNIT_RADIUS[type] * zoom, BAR_MIN_WIDTH), BAR_MAX_WIDTH);
}

/** How far the top of a unit's bar is above its middle, in CSS pixels. */
export function unitBarRise(type: UnitType, zoom: number): number {
  return MARK_HEIGHT[type] * zoom + BAR_GAP + BAR_HEIGHT;
}

/**
 * Draws one unit's bar at the place `x`, `y` in tiles, which the transform of the caller
 * maps in CSS pixels. Shared with the units that a flare is hurting.
 */
function drawUnitBar(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  unit: Unit,
  { centre, zoom, viewport }: Camera,
  x: number,
  y: number,
): void {
  const width = unitBarWidth(unit.type, zoom);
  const left = (x - centre.x) * zoom + viewport.width / 2 - width / 2;
  const top = (y - centre.y) * zoom + viewport.height / 2 - unitBarRise(unit.type, zoom);
  const share = Math.min(Math.max(unit.health / fullHealthOf(state, unit), 0), 1);
  context.fillStyle = INTERFACE_INK.under;
  context.fillRect(left, top, width, BAR_HEIGHT);
  context.fillStyle = healthInk(share);
  context.fillRect(left, top, width * share, BAR_HEIGHT);
}

/** Draws the health of one unit above it, even if it isn't selected. Leaves the transform changed. */
export function drawHealthBar(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  unit: Unit,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawUnitBar(
    context,
    state,
    unit,
    camera,
    blend(unit.prevX, unit.x, alpha),
    blend(unit.prevY, unit.y, alpha),
  );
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

/** How far a building's ring stands off its footprint, in tiles. */
const BUILDING_RING_GAP = 0.12;

/** Draws a ring round each selected building (AC-CTL-001.7). Leaves the transform changed. */
export function drawBuildingRings(
  context: CanvasRenderingContext2D,
  buildings: readonly Pick<Building, 'id' | 'type' | 'x' | 'y'>[],
  selected: ReadonlySet<number>,
  camera: Camera,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  const { centre, zoom, viewport } = camera;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const building of buildings) {
    if (!selected.has(building.id)) continue;
    const middle = middleOf(building);
    if (!isNear(camera, middle.x, middle.y)) continue;
    const { width, height } = footprintOf(building);
    const gap = BUILDING_RING_GAP * zoom;
    context.beginPath();
    context.roundRect(
      (middle.x - width / 2 - centre.x) * zoom + viewport.width / 2 - gap,
      (middle.y - height / 2 - centre.y) * zoom + viewport.height / 2 - gap,
      width * zoom + gap * 2,
      height * zoom + gap * 2,
      gap * 2,
    );
    // Dark under light, so that it shows on light ground and dark ground alike.
    context.strokeStyle = INTERFACE_INK.under;
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = INTERFACE_INK.select;
    context.lineWidth = 2;
    context.stroke();
  }
}

/** Draws the health of each selected building above it (AC-CTL-001.7). Leaves the transform changed. */
export function drawBuildingHealthBars(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  buildings: readonly Building[],
  selected: ReadonlySet<number>,
  camera: Camera,
  pixelRatio: number,
): void {
  if (selected.size === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const building of buildings) {
    if (!selected.has(building.id)) continue;
    const middle = middleOf(building);
    if (!isNear(camera, middle.x, middle.y)) continue;
    drawBuildingBar(context, state, building, camera);
  }
}

/** Draws the health of one building above it, even if it isn't selected. Leaves the transform changed. */
export function drawBuildingHealthBar(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  building: Building,
  camera: Camera,
  pixelRatio: number,
): void {
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawBuildingBar(context, state, building, camera);
}

function drawBuildingBar(
  context: CanvasRenderingContext2D,
  state: WithBonuses,
  building: Building,
  { centre, zoom, viewport }: Camera,
): void {
  // Not through `footprintOf` and `middleOf`, which allocate.
  const { width: tiles } = VALUES.buildings[building.type].size;
  const width = Math.min(Math.max(tiles * zoom, BAR_MIN_WIDTH), BUILDING_BAR_MAX_WIDTH);
  const left = (building.x + tiles / 2 - centre.x) * zoom + viewport.width / 2 - width / 2;
  const top =
    (building.y - centre.y) * zoom +
    viewport.height / 2 -
    BUILDING_RING_GAP * zoom -
    BAR_GAP -
    BAR_HEIGHT;
  const full = buildingHealthOf(state, building.type, building.faction);
  const share = Math.min(Math.max(building.health / full, 0), 1);
  context.fillStyle = INTERFACE_INK.under;
  context.fillRect(left, top, width, BAR_HEIGHT);
  context.fillStyle = healthInk(share);
  context.fillRect(left, top, width * share, BAR_HEIGHT);
}
