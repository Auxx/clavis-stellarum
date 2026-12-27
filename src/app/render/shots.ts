import { type FiringWeapon, isFiringWeapon, shellOf } from '../../game/combat/weapons';
import type { MissionEvent, ShotFired } from '../../game/events';
import type { Camera } from './camera';
import { ARC_INK, SHOT_INK } from './palette';
import { MUZZLE } from './unit-sprites';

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

const LOOKS: Record<Exclude<FiringWeapon, 'arcBot' | 'artillery'>, Look> = {
  rifleInfantry: { ms: 100, length: 0.7, width: 1.5, trail: false },
  augmentedTrooper: { ms: 100, length: 0.7, width: 1.5, trail: false },
  rocketInfantry: { ms: 300, length: 0.4, width: 3.5, trail: true },
  mainTank: { ms: 130, length: 1, width: 3, trail: false },
  gunTurret: { ms: 120, length: 0.9, width: 2.5, trail: false },
  mech: { ms: 100, length: 0.6, width: 1.5, trail: false },
  deployedMech: { ms: 130, length: 1.2, width: 3.5, trail: false },
  // Gone before the next one, which comes after 200 ms.
  scoutVehicle: { ms: 90, length: 0.6, width: 1.5, trail: false },
};
const TRAIL_WIDTH = 2;

/**
 * An arc bot's shot doesn't fly. It is a jagged arc all the way from its prongs to the target,
 * which leaps to another shape a few times and is gone long before the next one.
 */
const ARC = {
  ms: 180,
  /** How long it keeps a shape. */
  leapMs: 45,
  /** The line's width, in CSS pixels. */
  width: 2.5,
};
/** How far each bend of the arc is beside the straight way, in tiles. One row for each shape. */
const ARC_BENDS = [
  [0.22, -0.16, 0.28, -0.24, 0.12],
  [-0.18, 0.26, -0.12, 0.2, -0.26],
  [0.14, 0.24, -0.26, 0.1, -0.2],
  [-0.26, -0.1, 0.2, -0.22, 0.18],
] as const;

/** For a shell, which `drawShells` shows, this is only how long its flash can. */
const SHELL_MS = 100;

/** How long a weapon's shot shows. */
function timeOf(weapon: FiringWeapon): number {
  if (weapon === 'arcBot') return ARC.ms;
  return weapon === 'artillery' ? SHELL_MS : LOOKS[weapon].ms;
}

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

  /**
   * Call after every tick, because the mission only holds the events of the last one. `isShown` says
   * whether the player may see a shot that fires a shell. One that flies to a place they don't see
   * would tell of a fight far from everything of theirs.
   */
  record(
    events: readonly MissionEvent[],
    isShown: (shot: ShotFired) => boolean = () => true,
  ): void {
    for (const event of events) {
      if (event.type !== 'fired' || !isVisible(event)) continue;
      if (shellOf(event.weapon) && !isShown(event)) continue;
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
      if (shot.ageMs < timeOf(shot.event.weapon)) shots[kept++] = shot;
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
    if (event.weapon === 'artillery') continue;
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
    const distance = Math.hypot(toX - fromX, toY - fromY);
    if (distance === 0) continue;
    if (event.weapon === 'arcBot') {
      drawArc(context, fromX, fromY, toX - fromX, toY - fromY, distance, ageMs, zoom);
      continue;
    }
    const look = LOOKS[event.weapon];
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

/** Strokes an arc from the prongs of an arc bot to its target. All but the age is in CSS pixels. */
function drawArc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  distance: number,
  ageMs: number,
  zoom: number,
): void {
  const bends = ARC_BENDS[Math.floor(ageMs / ARC.leapMs) % ARC_BENDS.length] as readonly number[];
  const start = Math.min((MUZZLE.arcBot.x * zoom) / distance, 1);
  context.globalAlpha = 1;
  context.beginPath();
  context.moveTo(x + dx * start, y + dy * start);
  for (let i = 0; i < bends.length; i++) {
    const share = start + ((1 - start) * (i + 1)) / (bends.length + 1);
    const aside = ((bends[i] as number) * zoom) / distance;
    context.lineTo(x + dx * share - dy * aside, y + dy * share + dx * aside);
  }
  context.lineTo(x + dx, y + dy);
  // Dark under light, so that it shows on light ground too, and a bright middle.
  context.strokeStyle = SHOT_INK.under;
  context.lineWidth = ARC.width + 2.5;
  context.stroke();
  context.strokeStyle = ARC_INK.glow;
  context.lineWidth = ARC.width;
  context.stroke();
  context.strokeStyle = ARC_INK.core;
  context.lineWidth = ARC.width / 2;
  context.stroke();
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
