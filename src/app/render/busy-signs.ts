import type { Building } from '../../game/buildings/building';
import { constructionOf } from '../../game/buildings/construction';
import { TICK_RATE } from '../../game/clock';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/** How wide the sign is, in CSS pixels, so that it is as easy to see at every zoom. */
export const SIGN_SIZE = 16;
/** How far the sign stands in from the corner, in CSS pixels. */
const SIGN_INSET = 2;
/** The arc covers this much of the circle, which leaves a gap that shows it turning. */
const ARC_LENGTH = Math.PI * 1.5;

/** Whether a harvester is unloading at a refinery, not only on its way or waiting (D-20.5). */
function isUnloadingAt(units: readonly Unit[], refinery: Building): boolean {
  for (const { health, order, harvest } of units) {
    if (health <= 0 || order !== null) continue;
    if (harvest?.phase === 'unloading' && harvest.refineryId === refinery.id) return true;
  }
  return false;
}

/**
 * Whether a building is busy: a finished camp centre with an unfinished building of its own,
 * a finished barracks or vehicle factory with a unit in its queue, or a finished refinery at
 * which a harvester is unloading (AC-BLD-005.1). One that is rising or destroyed is not
 * (D-20.5). Allocates nothing, because this runs in every frame.
 */
export function isBusy(
  state: { buildings: readonly Building[]; units: readonly Unit[] },
  building: Building,
): boolean {
  if (!building.finished || building.health <= 0) return false;
  if (building.type === 'campCentre') return constructionOf(state, building.id) !== undefined;
  if (building.type === 'substrateRefinery') return isUnloadingAt(state.units, building);
  return (building.production?.queue.length ?? 0) > 0;
}

/** How wide the sign is, in CSS pixels, on a building whose shorter side is `side` tiles. */
export function busySignSize(zoom: number, side: number): number {
  return Math.min(SIGN_SIZE, (side * zoom) / 2);
}

/**
 * The angle of the arc: one turn per second of the mission's own time, so that it stands
 * still while the mission is paused (AC-BLD-005.2) and keeps no time of its own (D-20.5).
 */
export function busySignAngle(tick: number, alpha: number): number {
  return ((tick + alpha) / TICK_RATE) * Math.PI * 2;
}

/** Draws a spinner round the origin: a light arc on a dark disc. `busySignAngle` turns it. */
export function drawSpinner(
  context: CanvasRenderingContext2D,
  radius: number,
  angle: number,
): void {
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.busyDisc;
  context.fill();
  context.beginPath();
  context.arc(0, 0, radius * 0.62, angle, angle + ARC_LENGTH);
  context.strokeStyle = INTERFACE_INK.busyArc;
  context.lineWidth = Math.max(radius * 0.3, 1);
  context.stroke();
}

/**
 * Draws a spinner in the upper right corner of each busy building of the faction that is on
 * the screen (AC-BLD-005.1). Allocates nothing. Leaves the transform changed.
 */
export function drawBusySigns(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
): void {
  const angle = busySignAngle(state.tick, alpha);
  for (const building of state.buildings) {
    if (building.faction !== faction || !isBusy(state, building)) continue;
    // Not through `footprintOf`, which allocates.
    const { width, height } = VALUES.buildings[building.type].size;
    const left = (building.x - centre.x) * zoom + viewport.width / 2;
    const top = (building.y - centre.y) * zoom + viewport.height / 2;
    const right = left + width * zoom;
    const bottom = top + height * zoom;
    if (right < 0 || left > viewport.width || bottom < 0 || top > viewport.height) continue;
    const radius = busySignSize(zoom, Math.min(width, height)) / 2;
    const inset = Math.min(SIGN_INSET, radius / 2);
    context.setTransform(
      pixelRatio,
      0,
      0,
      pixelRatio,
      (right - inset - radius) * pixelRatio,
      (top + inset + radius) * pixelRatio,
    );
    drawSpinner(context, radius, angle);
  }
}
