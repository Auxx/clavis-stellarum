import type { UnitDestroyed } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import type { UnitType } from '../../game/values';
import { sawDestroyed } from '../../game/vision';
import type { Camera } from './camera';
import { EXPLOSION_INK } from './palette';

/** An explosion that is being shown. */
export interface Explosion {
  readonly event: UnitDestroyed;
  /** Mission time since the first frame that showed it. */
  readonly ageMs: number;
}

const EXPLOSION_MS = 500;

/** How far each unit's explosion reaches, in tiles. */
const RADIUS: Record<UnitType, number> = {
  rifleInfantry: 0.6,
  rocketInfantry: 0.6,
  mainTank: 0.9,
  harvester: 1.1,
  mobileCamp: 1.4,
  scoutVehicle: 0.75,
  repairBot: 0.7,
  arcBot: 0.75,
  nipper: 0.4,
  slab: 1.3,
};

/**
 * The explosions to draw. They are effects and no part of the mission, so like the shots
 * they are kept here and run on mission time (D-31.9).
 */
export class Explosions {
  private readonly explosions: { event: UnitDestroyed; ageMs: number }[] = [];
  /** Explosions added since the last frame. Their time hasn't started. */
  private fresh = 0;

  /** Always the same list, so that a frame can hold on to it. */
  readonly current: readonly Explosion[] = this.explosions;

  /**
   * Call after every tick, because the mission only holds the events of the last one. An enemy
   * that a flare destroys out of sight is left out, because it would tell where it was.
   */
  record(state: MissionState, player: Faction, fogHidden = false): void {
    for (const event of state.events) {
      if (event.type !== 'destroyed' || event.kind !== 'unit') continue;
      if (!fogHidden && !sawDestroyed(state, player, event)) continue;
      this.explosions.push({ event, ageMs: 0 });
      this.fresh++;
    }
  }

  /** Call once per frame, before drawing, with the mission time since the frame before. */
  update(elapsedMs: number): void {
    const { explosions } = this;
    const shown = explosions.length - this.fresh;
    this.fresh = 0;
    // Kept ones move up over those that are gone, without a new list in every frame.
    let kept = 0;
    for (let i = 0; i < explosions.length; i++) {
      const explosion = explosions[i] as (typeof explosions)[number];
      if (i < shown) explosion.ageMs += elapsedMs;
      if (explosion.ageMs < EXPLOSION_MS) explosions[kept++] = explosion;
    }
    explosions.length = kept;
  }
}

/** Draws the explosions. Leaves the transform and the opacity changed. */
export function drawExplosions(
  context: CanvasRenderingContext2D,
  explosions: readonly Explosion[],
  { centre, zoom, viewport }: Camera,
  pixelRatio: number,
): void {
  if (explosions.length === 0) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const { event, ageMs } of explosions) {
    const x = (event.x - centre.x) * zoom + viewport.width / 2;
    const y = (event.y - centre.y) * zoom + viewport.height / 2;
    const full = RADIUS[event.unitType] * zoom;
    if (x + full < 0 || x - full > viewport.width || y + full < 0 || y - full > viewport.height) {
      continue;
    }
    const age = Math.min(ageMs / EXPLOSION_MS, 1);
    // Bursts fast and slows down.
    const radius = full * (0.4 + 0.6 * Math.sqrt(age));
    context.globalAlpha = 1 - age;
    disc(context, x, y, radius, EXPLOSION_INK.fire);
    disc(context, x, y, radius * 0.5 * (1 - age), EXPLOSION_INK.core);
  }
}

function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  ink: string,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = ink;
  context.fill();
}
