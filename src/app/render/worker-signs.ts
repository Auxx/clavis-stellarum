import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { shareGoneOver } from '../../game/units/workers';
import { canSee } from '../../game/vision';
import type { Camera } from './camera';
import { blend } from './interpolate';
import { INTERFACE_INK, MARK_INK } from './palette';
import { unitBarRise } from './selection-marks';

/** How wide the sign is, in CSS pixels, so that it is as easy to see at every zoom. */
export const WORKER_SIGN_SIZE = 18;
/** How thick the ring round it is that shows how far a change of sides is. */
const RING_WIDTH = 3;
const TOP = -Math.PI / 2;

/** Draws a tick round the origin, for a group that is with the player. */
function drawTick(context: CanvasRenderingContext2D, radius: number): void {
  context.beginPath();
  context.moveTo(-0.5 * radius, 0.02 * radius);
  context.lineTo(-0.14 * radius, 0.4 * radius);
  context.lineTo(0.52 * radius, -0.38 * radius);
  context.strokeStyle = INTERFACE_INK.select;
  context.lineWidth = 0.3 * radius;
  context.stroke();
}

/** Draws a leaf with its stalk round the origin, for a group that is with Shinsei. */
function drawLeaf(context: CanvasRenderingContext2D, radius: number): void {
  context.beginPath();
  context.moveTo(-0.45 * radius, 0.4 * radius);
  context.quadraticCurveTo(-0.6 * radius, -0.5 * radius, 0.55 * radius, -0.55 * radius);
  context.quadraticCurveTo(0.5 * radius, 0.6 * radius, -0.45 * radius, 0.4 * radius);
  context.closePath();
  context.fillStyle = INTERFACE_INK.healing;
  context.fill();
  context.beginPath();
  context.moveTo(-0.62 * radius, 0.6 * radius);
  context.lineTo(0.2 * radius, -0.2 * radius);
  context.strokeStyle = MARK_INK.green;
  context.lineWidth = 0.16 * radius;
  context.stroke();
}

/**
 * Draws over each group of workers that the faction sees whose it is, by a shape and not only a colour
 * (AC-UNT-018.7), and round that how far it is with going over to the other side (AC-UNT-018.2, 018.6).
 * Allocates nothing. Leaves the transform changed.
 */
export function drawWorkerSigns(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden: boolean,
): void {
  const radius = WORKER_SIGN_SIZE / 2;
  const reach = radius + RING_WIDTH;
  for (const unit of state.units) {
    if (!unit.workers || (!fogHidden && !canSee(state, faction, unit))) continue;
    const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom + viewport.width / 2;
    const y =
      (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom +
      viewport.height / 2 -
      unitBarRise(unit.type, zoom);
    if (x + reach < 0 || x - reach > viewport.width) continue;
    if (y + reach < 0 || y - reach > viewport.height) continue;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, x * pixelRatio, y * pixelRatio);
    const isPlayers = unit.faction === faction;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fillStyle = INTERFACE_INK.busyDisc;
    context.fill();
    if (isPlayers) drawTick(context, radius);
    else drawLeaf(context, radius);
    const share = shareGoneOver(unit);
    if (share === 0) continue;
    context.lineWidth = RING_WIDTH;
    context.beginPath();
    context.arc(0, 0, radius + RING_WIDTH / 2, 0, Math.PI * 2);
    context.strokeStyle = INTERFACE_INK.workersTrack;
    context.stroke();
    // In the colour of the side that is about to have them.
    context.beginPath();
    context.arc(0, 0, radius + RING_WIDTH / 2, TOP, TOP + share * Math.PI * 2);
    context.strokeStyle = isPlayers ? MARK_INK.green : MARK_INK[faction];
    context.stroke();
  }
}
