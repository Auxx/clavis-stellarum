import type { FuelBalance } from '../../game/economy/fuel';
import type { Faction } from '../../game/faction';
import { VALUES } from '../../game/values';
import { fuelLookOf } from './building-sprites';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';
import { type ShownBuilding, shownFuel } from './remembered-buildings';

/** How wide the sign is, in CSS pixels, so that it is as easy to see at every zoom. */
export const FUEL_SIGN_SIZE = 20;

/** How wide the sign is, in CSS pixels, on a building whose shorter side is `side` tiles. */
export function fuelSignSize(zoom: number, side: number): number {
  return Math.min(FUEL_SIGN_SIZE, (side * zoom) / 2);
}

/** The corners of the bolt, as shares of the disc's radius from its middle. */
const BOLT: readonly (readonly [number, number])[] = [
  [0.2, -0.75],
  [-0.45, 0.12],
  [-0.02, 0.12],
  [-0.2, 0.75],
  [0.45, -0.12],
  [0.02, -0.12],
];

/** Draws a lightning bolt on a dark disc round the origin. */
function drawBolt(context: CanvasRenderingContext2D, radius: number): void {
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = INTERFACE_INK.busyDisc;
  context.fill();
  context.beginPath();
  for (let corner = 0; corner < BOLT.length; corner++) {
    const x = (BOLT[corner]?.[0] ?? 0) * radius;
    const y = (BOLT[corner]?.[1] ?? 0) * radius;
    if (corner === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fillStyle = INTERFACE_INK.noFuelBolt;
  context.fill();
}

/**
 * Draws a lightning sign in the middle of each building that a lack of fuel slows or stops
 * (AC-ECO-004.7), by the same fuel as it is dimmed by (D-47.4). One that is rising needs no
 * fuel yet. Allocates nothing. Leaves the transform changed.
 */
export function drawFuelSigns(
  context: CanvasRenderingContext2D,
  buildings: readonly ShownBuilding[],
  fuel: Record<Faction, FuelBalance>,
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  for (const building of buildings) {
    const { type, faction, finished } = building;
    if (!finished || fuelLookOf(type, shownFuel(building, fuel[faction])) === 'full') continue;
    const { width, height } = VALUES.buildings[type].size;
    const x = (building.x + width / 2 - centre.x) * zoom + viewport.width / 2;
    const y = (building.y + height / 2 - centre.y) * zoom + viewport.height / 2;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, x * pixelRatio, y * pixelRatio);
    drawBolt(context, fuelSignSize(zoom, Math.min(width, height)) / 2);
  }
}
