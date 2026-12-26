import type { MissionState } from '../../game/mission';
import { busySignAngle, drawSpinner } from './busy-signs';
import type { Point } from '../../game/units/unit';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';

/** Sizes in CSS pixels, so that the marks read at every zoom. */
const DIAMOND_RADIUS = 7;
/** The outline round it has the same shape. */
const RING_RADIUS = 16;
const RING_WIDTH = 2;
/** How large the ring is at the start and at the end of its pulse, against its size at rest. */
const PULSE_FROM = 0.5;
const PULSE_TO = 1.7;
/** How long one pulse of the ring takes, in milliseconds of real time. */
export const GOAL_PULSE_MS = 1800;
/** As wide as the mark that it takes the place of. */
const SPINNER_RADIUS = 16;
/** From the tip of the arrow to its back corners, and to the notch between them. */
const ARROW_TIP = 15;
const ARROW_BACK = 11;
const ARROW_NOTCH = 5;
const ARROW_HALF_WIDTH = 13;
/** How much wider the dark line under a shape is, which is drawn along its edge. */
const UNDER_WIDTH = 4;
/** How far the middle of the arrow stays from the edge, so that all of it shows. */
const EDGE_GAP = 24;

/**
 * Shows where the current goals are (AC-STO-003.3, AC-STO-003.8): a diamond in a ring over a
 * place on the screen, and for one that isn't, an arrow at the edge that points to it. The arrow is
 * where the line from the middle of the free part of the screen to the place crosses its edge, so
 * it moves along the edges with the camera. Goals without a place have neither. A goal with several
 * places has a mark over each, and an arrow only while none is on the screen, to the nearest.
 *
 * Once the last goal is done, the mission waits for the last words. Until it ends, a spinner turns
 * over the place of that goal, so that the player knows they are in the right place (AC-STO-003.9).
 * The ring grows and fades with `pulse`, in [0, 1), and is still without it. Allocates nothing,
 * because this runs in every frame. Leaves the transform changed.
 */
export function drawGoalMarks(
  context: CanvasRenderingContext2D,
  { story, tick, result }: MissionState,
  camera: Camera,
  alpha: number,
  pixelRatio: number,
  pulse?: number,
): void {
  if (!story) return;
  const { goals, endsAt } = story;
  const { centre, zoom, viewport } = camera;
  const last = endsAt !== null && !result ? goals.at(-1) : undefined;
  if (last?.place) {
    const x = (last.place.x - centre.x) * zoom + viewport.width / 2;
    const y = (last.place.y - centre.y) * zoom + viewport.height / 2;
    moveTo(context, x, y, 1, 0, pixelRatio);
    drawSpinner(context, SPINNER_RADIUS, busySignAngle(tick, alpha));
  }
  const { width, height, top = 0, bottom = 0 } = viewport;
  const middleX = width / 2;
  const middleY = (top + height - bottom) / 2;
  for (const { done, place, otherPlaces } of goals) {
    if (done || !place) continue;
    let nearest = place;
    for (const other of otherPlaces)
      if (howFarOut(other, camera) < howFarOut(nearest, camera)) nearest = other;
    // The first place comes last.
    for (let i = 0; i <= otherPlaces.length; i++) {
      const one = otherPlaces[i] ?? place;
      const x = (one.x - centre.x) * zoom + width / 2;
      const y = (one.y - centre.y) * zoom + height / 2;
      const factor = howFarOut(one, camera);
      if (factor <= 1) {
        moveTo(context, x, y, 1, 0, pixelRatio);
        drawPlaceMark(context, pulse);
      } else if (one === nearest) {
        const dx = x - middleX;
        const dy = y - middleY;
        const length = Math.hypot(dx, dy);
        const edgeX = middleX + dx / factor;
        const edgeY = middleY + dy / factor;
        moveTo(context, edgeX, edgeY, dx / length, dy / length, pixelRatio);
        drawArrow(context);
      }
    }
  }
}

/**
 * How far a place is from the middle of the free part of the screen, where 1 is as far as an arrow
 * may be.
 */
function howFarOut({ x, y }: Point, { centre, zoom, viewport }: Camera): number {
  const { width, height, top = 0, bottom = 0, sides = 0 } = viewport;
  // Never nothing, on however small a screen.
  const reachX = Math.max(1, width / 2 - sides - EDGE_GAP);
  const reachY = Math.max(1, (height - top - bottom) / 2 - EDGE_GAP);
  const middleY = (top + height - bottom) / 2;
  return Math.max(
    Math.abs((x - centre.x) * zoom) / reachX,
    Math.abs((y - centre.y) * zoom + height / 2 - middleY) / reachY,
  );
}

/** Puts the origin at a place on the screen, and turns the x axis to a direction of length 1. */
function moveTo(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  cos: number,
  sin: number,
  pixelRatio: number,
): void {
  context.setTransform(
    cos * pixelRatio,
    sin * pixelRatio,
    -sin * pixelRatio,
    cos * pixelRatio,
    x * pixelRatio,
    y * pixelRatio,
  );
}

function drawPlaceMark(context: CanvasRenderingContext2D, pulse?: number): void {
  // Fast at first, then slower.
  const spread = pulse === undefined ? undefined : pulse * (2 - pulse);
  const scale = spread === undefined ? 1 : PULSE_FROM + (PULSE_TO - PULSE_FROM) * spread;
  context.globalAlpha = 1 - (spread ?? 0);
  traceDiamond(context, RING_RADIUS * scale);
  context.strokeStyle = INTERFACE_INK.under;
  context.lineWidth = RING_WIDTH + UNDER_WIDTH / 2;
  context.stroke();
  context.strokeStyle = INTERFACE_INK.goal;
  context.lineWidth = RING_WIDTH;
  context.stroke();
  context.globalAlpha = 1;

  traceDiamond(context, DIAMOND_RADIUS);
  fillOverDark(context);
}

function traceDiamond(context: CanvasRenderingContext2D, radius: number): void {
  context.beginPath();
  context.moveTo(0, -radius);
  context.lineTo(radius, 0);
  context.lineTo(0, radius);
  context.lineTo(-radius, 0);
  context.closePath();
}

/** Points along the x axis. */
function drawArrow(context: CanvasRenderingContext2D): void {
  context.beginPath();
  context.moveTo(ARROW_TIP, 0);
  context.lineTo(-ARROW_BACK, ARROW_HALF_WIDTH);
  context.lineTo(-ARROW_NOTCH, 0);
  context.lineTo(-ARROW_BACK, -ARROW_HALF_WIDTH);
  context.closePath();
  fillOverDark(context);
}

/** Fills the path over a dark edge, so that it shows on light and dark ground. */
function fillOverDark(context: CanvasRenderingContext2D): void {
  context.strokeStyle = INTERFACE_INK.under;
  context.lineWidth = UNDER_WIDTH;
  context.stroke();
  context.fillStyle = INTERFACE_INK.goal;
  context.fill();
}
