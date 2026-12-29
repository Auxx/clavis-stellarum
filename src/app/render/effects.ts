import { shellOf } from '../../game/combat/weapons';
import type { BankExploded, ShellLanded, UnitDestroyed } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { type UnitType, VALUES } from '../../game/values';
import { isTileInSight, sawDestroyed } from '../../game/vision';
import type { Camera } from './camera';
import { EXPLOSION_INK } from './palette';

/** An explosion that is being shown. */
export interface Explosion {
  readonly event: UnitDestroyed | BankExploded | ShellLanded;
  /** Mission time since the first frame that showed it. */
  readonly ageMs: number;
}

const EXPLOSION_MS = 500;
/** That of a capacitor bank, which is much larger. */
const BANK_EXPLOSION_MS = 900;
/** That of a shell where it lands, which reaches as far as it does damage. */
const SHELL_EXPLOSION_MS = 600;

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
  mech: 1.1,
  artillery: 0.85,
  nipper: 0.4,
  slab: 1.3,
  augmentedTrooper: 0.6,
  tamedBeast: 0.65,
  chimera: 1.7,
  shieldCarrier: 0.9,
  // Nothing destroys them.
  workers: 0,
};

/** As far as it does damage, from the middle of the bank (AC-BLD-008.9). */
const BANK_RADIUS =
  VALUES.buildings.capacitorBank.size.width / 2 + VALUES.overcharge.explosion.reach;

function lifeOf({ event }: Explosion): number {
  if (event.type === 'shellLanded') return SHELL_EXPLOSION_MS;
  return event.type === 'exploded' ? BANK_EXPLOSION_MS : EXPLOSION_MS;
}

/** How far an explosion reaches, in tiles. */
function radiusOf(event: Explosion['event']): number {
  if (event.type === 'shellLanded') return shellOf(event.weapon)?.radius ?? 0;
  return event.type === 'exploded' ? BANK_RADIUS : RADIUS[event.unitType];
}

/** Whether the player sees it: where a shell lands, and else as `sawDestroyed` says. */
function isSeen(state: MissionState, player: Faction, event: Explosion['event']): boolean {
  if (event.type !== 'shellLanded') return sawDestroyed(state, player, event);
  return isTileInSight(state, player, Math.floor(event.x), Math.floor(event.y));
}

/**
 * The explosions to draw. They are effects and no part of the mission, so like the shots
 * they are kept here and run on mission time (D-31.9).
 */
export class Explosions {
  private readonly explosions: { event: Explosion['event']; ageMs: number }[] = [];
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
      const explodes =
        event.type === 'exploded' ||
        event.type === 'shellLanded' ||
        (event.type === 'destroyed' && event.kind === 'unit');
      if (!explodes) continue;
      if (!fogHidden && !isSeen(state, player, event)) continue;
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
      if (explosion.ageMs < lifeOf(explosion)) explosions[kept++] = explosion;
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
  for (const explosion of explosions) {
    const { event, ageMs } = explosion;
    const x = (event.x - centre.x) * zoom + viewport.width / 2;
    const y = (event.y - centre.y) * zoom + viewport.height / 2;
    const full = radiusOf(event) * zoom;
    if (x + full < 0 || x - full > viewport.width || y + full < 0 || y - full > viewport.height) {
      continue;
    }
    const age = Math.min(ageMs / lifeOf(explosion), 1);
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
