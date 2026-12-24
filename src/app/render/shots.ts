import { type FiringWeapon, isFiringWeapon } from '../../game/combat/weapons';
import type { MissionEvent, ShotFired } from '../../game/events';
import type { Camera } from './camera';
import { SHOT_INK } from './palette';

/** A shot that can be shown, which a bite can't. */
type VisibleShot = ShotFired & { weapon: FiringWeapon };

/** A shot that is being shown. */
export interface Shot {
  readonly event: VisibleShot;
  /** Mission time since the first frame that showed it. */
  readonly ageMs: number;
}

/** How a weapon's shot is shown. The length is that of its flying part, in tiles. */
interface Look {
  ms: number;
  length: number;
  /** The line's width, in CSS pixels. */
  width: number;
  /** Whether it leaves a trail back to the shooter. */
  trail: boolean;
}

const LOOKS: Record<FiringWeapon, Look> = {
  rifleInfantry: { ms: 100, length: 0.7, width: 1.5, trail: false },
  rocketInfantry: { ms: 300, length: 0.4, width: 3.5, trail: true },
  mainTank: { ms: 130, length: 1, width: 3, trail: false },
  gunTurret: { ms: 120, length: 0.9, width: 2.5, trail: false },
  // Gone before the next one, which comes after 200 ms.
  scoutVehicle: { ms: 90, length: 0.6, width: 1.5, trail: false },
};
const TRAIL_WIDTH = 2;

/**
 * The shots to draw. They are effects and no part of the mission, but they show what happens
 * in it, so they run on mission time: at its speed, and not while it is paused (D-31.9).
 */
export class Shots {
  private readonly shots: { event: VisibleShot; ageMs: number }[] = [];
  /** Shots added since the last frame. Their time hasn't started. */
  private fresh = 0;

  /** Always the same list, so that a frame can hold on to it. */
  readonly current: readonly Shot[] = this.shots;

  /** Call after every tick, because the mission only holds the events of the last one. */
  record(events: readonly MissionEvent[]): void {
    for (const event of events) {
      if (event.type !== 'fired' || !isVisible(event)) continue;
      this.shots.push({ event, ageMs: 0 });
      this.fresh++;
    }
  }

  /** Call once per frame, before drawing, with the mission time since the frame before. */
  update(elapsedMs: number): void {
    const { shots } = this;
    const shown = shots.length - this.fresh;
    this.fresh = 0;
    // Kept ones move up over those that are gone, without a new list in every frame.
    let kept = 0;
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i] as (typeof shots)[number];
      if (i < shown) shot.ageMs += elapsedMs;
      if (shot.ageMs < LOOKS[shot.event.weapon].ms) shots[kept++] = shot;
    }
    shots.length = kept;
  }
}

function isVisible(event: ShotFired): event is VisibleShot {
  return isFiringWeapon(event.weapon);
}

/** Draws the shots. Leaves the transform and the opacity changed. */
export function drawShots(
  context: CanvasRenderingContext2D,
  shots: readonly Shot[],
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  if (shots.length === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const halfWidth = viewport.width / 2;
  const halfHeight = viewport.height / 2;
  for (const { event, ageMs } of shots) {
    const fromX = (event.fromX - centre.x) * zoom + halfWidth;
    const fromY = (event.fromY - centre.y) * zoom + halfHeight;
    const toX = (event.toX - centre.x) * zoom + halfWidth;
    const toY = (event.toY - centre.y) * zoom + halfHeight;
    // Skipped only if both ends are beyond the same edge.
    if (
      Math.max(fromX, toX) < 0 ||
      Math.min(fromX, toX) > viewport.width ||
      Math.max(fromY, toY) < 0 ||
      Math.min(fromY, toY) > viewport.height
    ) {
      continue;
    }
    const look = LOOKS[event.weapon];
    const distance = Math.hypot(toX - fromX, toY - fromY);
    if (distance === 0) continue;
    const age = Math.min(ageMs / look.ms, 1);
    const length = Math.min(look.length * zoom, distance);
    // The front of the shot, as shares of the way: it starts a length out and ends at the target.
    const head = (length + (distance - length) * age) / distance;
    const tail = head - length / distance;
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (look.trail) {
      context.globalAlpha = 1 - age / 2;
      line(context, fromX, fromY, dx, dy, 0, head, TRAIL_WIDTH, SHOT_INK.trail);
    }
    context.globalAlpha = 1;
    line(
      context,
      fromX,
      fromY,
      dx,
      dy,
      tail,
      head,
      look.width,
      look.trail ? SHOT_INK.rocket : SHOT_INK.tracer,
    );
  }
}

/** Strokes a part of the way from a point, between two shares of it. */
function line(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  start: number,
  end: number,
  width: number,
  ink: string,
): void {
  context.beginPath();
  context.moveTo(x + dx * start, y + dy * start);
  context.lineTo(x + dx * end, y + dy * end);
  // Dark under light, so that it shows on light ground too.
  context.strokeStyle = SHOT_INK.under;
  context.lineWidth = width + 1.5;
  context.stroke();
  context.strokeStyle = ink;
  context.lineWidth = width;
  context.stroke();
}
