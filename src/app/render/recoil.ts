import type { TurretedType } from '../../game/combat/weapons';
import type { MissionEvent } from '../../game/events';
import type { UnitType } from '../../game/values';

/** How long the animation of a shot lasts on the one who fired. */
const RECOIL_MS = 500;
/**
 * How far a gun jumps back, in the art set's units. That of a scout vehicle fires again before
 * it has settled, so it only trembles.
 */
const KICK: Record<TurretedType, number> = { mainTank: 3, scoutVehicle: 1 };
/** The share of the way back that is left after each 1/60 second. */
const KEPT = 0.88;
const STEP_MS = 1000 / 60;
/** The age of a shot that no frame has shown yet. */
const FRESH = -1;

/**
 * How far a gun is back this long after its shot, in the art set's units. By the time and
 * not by the frame, so that it looks the same at any frame rate.
 */
export function recoilBack(type: TurretedType, ageMs: number | undefined): number {
  return ageMs === undefined ? 0 : KICK[type] * KEPT ** (ageMs / STEP_MS);
}

/**
 * How an animal snaps forward as it attacks (D-9.21), and how artillery, whose gun is fixed to it, is
 * thrown back by its shot: how far forward, in the art set's units, and
 * after how long it is farthest and back. The heavy slab and chimera are the slower ones. Each must
 * be back by the time the attack is forgotten, and before it can attack again.
 */
const LUNGE: Partial<Record<UnitType, { far: number; peakMs: number; backMs: number }>> = {
  nipper: { far: 3, peakMs: 80, backMs: 250 },
  slab: { far: 5, peakMs: 150, backMs: RECOIL_MS },
  tamedBeast: { far: 4, peakMs: 80, backMs: 300 },
  chimera: { far: 5, peakMs: 130, backMs: RECOIL_MS },
  artillery: { far: -3, peakMs: 50, backMs: RECOIL_MS },
};

/** The farthest that a unit's body gets forward or back, in the art set's units. */
export function lungeReach(type: UnitType): number {
  return Math.abs(LUNGE[type]?.far ?? 0);
}

/**
 * How far a unit's body is forward this long after its attack, in the art set's units, less than 0
 * for one that is thrown back: 0 for most units. It goes out fast and slows down, and starts back slowly.
 */
export function lungeForward(type: UnitType, ageMs: number | undefined): number {
  const lunge = LUNGE[type];
  if (!lunge || ageMs === undefined || ageMs >= lunge.backMs) return 0;
  const { far, peakMs, backMs } = lunge;
  // The share of a quarter turn from the place it was in to the farthest.
  const turn = ageMs < peakMs ? ageMs / peakMs : (backMs - ageMs) / (backMs - peakMs);
  return far * Math.sin((turn * Math.PI) / 2);
}

/**
 * How long ago each unit or gun turret fired, for what shows on it. It runs on the same
 * time as the shots.
 */
export class Recoil {
  /** By the id of the shooter. Units and buildings are numbered together. */
  private readonly ages = new Map<number, number>();

  /** Call after every tick, because the mission only holds the events of the last one. */
  record(events: readonly MissionEvent[]): void {
    for (const event of events) {
      if (event.type === 'fired') this.ages.set(event.shooterId, FRESH);
    }
  }

  /** Call once per frame, before drawing, with the time since the frame before. */
  update(elapsedMs: number): void {
    const { ages } = this;
    for (const [id, age] of ages) {
      const next = age === FRESH ? 0 : age + elapsedMs;
      // Forgotten, and so are those that were destroyed since they fired.
      if (next < RECOIL_MS) ages.set(id, next);
      else ages.delete(id);
    }
  }

  /** The time since a shooter last fired, while its animation lasts. */
  ageOf(id: number): number | undefined {
    const age = this.ages.get(id);
    return age === FRESH ? 0 : age;
  }
}
