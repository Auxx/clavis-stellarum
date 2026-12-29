import { isDark } from '../../game/combat/shields';
import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { canSee } from '../../game/vision';
import type { Camera } from './camera';
import { blend } from './interpolate';
import { INTERFACE_INK } from './palette';
import { RING_RADIUS } from './selection-marks';

/** In how many pieces the ring breaks as the shield gets weaker. */
const PIECES = 16;
const PIECE = (Math.PI * 2) / PIECES;
/** What is left of each piece just before the shield goes dark, so that its reach shows until then. */
const LEAST = 0.12;
/** In CSS pixels: the light line, and the dark one under it. */
const LINE = 1.5;
const UNDER = 3.5;

/** How long the flash of a hit shows, in mission time. */
export const SHIELD_HIT_MS = 300;
/** The age of a hit that no frame has shown yet. */
const FRESH = -1;
/** How far beyond the ring of a selected unit a flash starts and ends, in tiles. */
const FLASH_FROM = 0.05;
const FLASH_TO = 0.4;
/** The corners of the flash, which tell it from the round marks. */
const CORNERS = 6;

/**
 * How long ago a shield last stopped a hit on each unit. Like the explosions, it is an effect and no
 * part of the mission, and runs on mission time (D-31.9).
 */
export class ShieldHits {
  private readonly ages = new Map<number, number>();

  /** How many units have a flash. */
  get size(): number {
    return this.ages.size;
  }

  /** Call after every tick, because the mission only holds the events of the last one. */
  record(events: readonly MissionEvent[]): void {
    for (const event of events) {
      if (event.type === 'shieldHit') this.ages.set(event.targetId, FRESH);
    }
  }

  /** Call once per frame, before drawing, with the mission time since the frame before. */
  update(elapsedMs: number): void {
    const { ages } = this;
    if (ages.size === 0) return;
    for (const [id, age] of ages) {
      const next = age === FRESH ? 0 : age + elapsedMs;
      if (next < SHIELD_HIT_MS) ages.set(id, next);
      else ages.delete(id);
    }
  }

  /** The time since the last hit on a unit, while its flash lasts. */
  ageOf(id: number): number | undefined {
    const age = this.ages.get(id);
    return age === FRESH ? 0 : age;
  }
}

/**
 * Draws a ring on the ground as far as each shield reaches (AC-UNT-017.8). It is closed at full
 * strength, and breaks into pieces that get shorter, all round, so that the reach shows however weak
 * the shield is. A dark one has none. Allocates nothing. Leaves the transform changed.
 */
export function drawShields(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden: boolean,
): void {
  const radius = VALUES.shields.reach * zoom;
  for (const unit of state.units) {
    const { shield } = unit;
    if (!shield || unit.health <= 0 || isDark(shield)) continue;
    if (!fogHidden && !canSee(state, faction, unit)) continue;
    const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom + viewport.width / 2;
    const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom + viewport.height / 2;
    if (!isOnScreen(viewport, x, y, radius + UNDER)) continue;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.beginPath();
    traceRing(context, x, y, radius, shield.strength / VALUES.shields.strength);
    strokeOver(context, INTERFACE_INK.shield);
  }
}

/** Adds a ring to the path, of which this share is there. */
function traceRing(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  share: number,
): void {
  if (share >= 1) {
    context.arc(x, y, radius, 0, Math.PI * 2);
    return;
  }
  const half = (PIECE * (LEAST + (1 - LEAST) * share)) / 2;
  for (let i = 0; i < PIECES; i++) {
    const middle = i * PIECE;
    context.moveTo(x + Math.cos(middle - half) * radius, y + Math.sin(middle - half) * radius);
    context.arc(x, y, radius, middle - half, middle + half);
  }
}

/**
 * Draws a six-sided flash that spreads from under each unit whose hit a shield has just stopped. It
 * lies on the ground, so that it never hides the unit. Allocates nothing. Leaves the transform and
 * the opacity changed.
 */
export function drawShieldHits(
  context: CanvasRenderingContext2D,
  state: MissionState,
  faction: Faction,
  hits: ShieldHits,
  { centre, zoom, viewport }: Camera,
  alpha: number,
  pixelRatio: number,
  fogHidden: boolean,
): void {
  if (hits.size === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const unit of state.units) {
    const age = hits.ageOf(unit.id);
    if (age === undefined || (!fogHidden && !canSee(state, faction, unit))) continue;
    const x = (blend(unit.prevX, unit.x, alpha) - centre.x) * zoom + viewport.width / 2;
    const y = (blend(unit.prevY, unit.y, alpha) - centre.y) * zoom + viewport.height / 2;
    const radius = flashRadius(unit, age / SHIELD_HIT_MS) * zoom;
    if (!isOnScreen(viewport, x, y, radius + UNDER)) continue;
    context.beginPath();
    for (let i = 0; i < CORNERS; i++) {
      const angle = (i / CORNERS) * Math.PI * 2;
      const cornerX = x + Math.cos(angle) * radius;
      const cornerY = y + Math.sin(angle) * radius;
      if (i === 0) context.moveTo(cornerX, cornerY);
      else context.lineTo(cornerX, cornerY);
    }
    context.closePath();
    context.globalAlpha = 1 - age / SHIELD_HIT_MS;
    strokeOver(context, INTERFACE_INK.shieldHit);
  }
}

/** How far a flash has spread after a share of its time, in tiles. */
function flashRadius({ type }: Unit, share: number): number {
  return RING_RADIUS[type] + FLASH_FROM + (FLASH_TO - FLASH_FROM) * share;
}

/** Strokes the path dark under light, so that it shows on light ground and dark ground alike. */
function strokeOver(context: CanvasRenderingContext2D, ink: string): void {
  context.strokeStyle = INTERFACE_INK.under;
  context.lineWidth = UNDER;
  context.stroke();
  context.strokeStyle = ink;
  context.lineWidth = LINE;
  context.stroke();
}

function isOnScreen(
  { width, height }: Camera['viewport'],
  x: number,
  y: number,
  reach: number,
): boolean {
  return x + reach >= 0 && x - reach <= width && y + reach >= 0 && y - reach <= height;
}
