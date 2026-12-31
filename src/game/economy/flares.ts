import { flareDamageOf } from '../bonuses';
import { secondsToTicks, TICK_RATE } from '../clock';
import { armourOf } from '../combat/damage';
import { hasGivenUp } from '../enemy/gave-up';
import type { Faction } from '../faction';
import { isInShelter } from '../map/map-data';
import type { MissionState } from '../mission';
import { nextFloat } from '../random';
import { isFactionUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { type FlareStrength, flareValuesOf } from './flare-strength';

/**
 * When a flare starts and ends, in ticks: the one under way, or else the next one. The
 * flare is on from `startTick` up to, not including, `endTick`.
 */
export interface FlareSchedule {
  startTick: number;
  endTick: number;
  /**
   * Whether the player was told of it, so that a warning goes on when the radar that made it early
   * stops (AC-RAD-004.3). When that is due is in `flare-warnings.ts`.
   */
  told: boolean;
  /** How long it lasts, what it leaves of the fuel and how much it hurts go by this (REQ-ECO-007). */
  strength: FlareStrength;
}

/** A flare of the usual length for its strength. */
function flareFrom(startTick: number, told: boolean, strength: FlareStrength): FlareSchedule {
  const endTick = startTick + secondsToTicks(flareValuesOf(strength).length);
  return { startTick, endTick, told, strength };
}

/** The first flare, at the time in VALUES (AC-ECO-005.1). */
export function firstFlare(): FlareSchedule {
  return flareFrom(secondsToTicks(VALUES.flares.first), false, 'ordinary');
}

/** A flare that the script announced, with its whole warning before it (AC-TUT-001.7). */
function announcedFrom(tick: number): FlareSchedule {
  return flareFrom(tick + secondsToTicks(VALUES.flares.warning), true, 'ordinary');
}

/**
 * Announces a flare in a mission without random ones (AC-TUT-001.7). While another is
 * planned or under way, it waits until that one is over. So what is said about its warning
 * has to go by `flareStatus`, and not by when this was called.
 */
export function announceFlare(state: MissionState): void {
  if (state.randomFlares) {
    throw new Error("A flare can't be announced in a mission with random flares");
  }
  if (state.flare) state.waitingFlares++;
  else state.flare = announcedFrom(state.tick);
}

/**
 * Plans a flare in a mission without random ones, without telling the player yet (REQ-RAD-004). It
 * starts after `seconds`, or as long ahead as a radar warns of it. Only one can be planned at a time.
 */
export function planFlare(
  state: MissionState,
  strength: FlareStrength = 'ordinary',
  seconds = flareValuesOf(strength).radarWarning,
): void {
  if (state.randomFlares || state.flare) {
    throw new Error("A flare can't be planned while there is another");
  }
  state.flare = flareFrom(state.tick + secondsToTicks(seconds), false, strength);
}

/** Has a flare that was planned not come after all. The player must not have been told of it. */
export function dropFlare(state: MissionState): void {
  if (state.flare?.told) throw new Error("A flare can't be dropped once the player knows of it");
  state.flare = null;
}

/**
 * Plans the next flare once the one before it is over. With random flares that is after a
 * gap in the range in VALUES, drawn with the mission's random generator, from the end of
 * the last flare (AC-ECO-005.1). Otherwise it is the next one that waits, or none. Flares
 * never overlap. Run it every tick.
 */
export function advanceFlares(state: MissionState): void {
  const { flare } = state;
  if (!flare || state.tick < flare.endTick) return;
  if (!state.randomFlares) {
    if (state.waitingFlares === 0) {
      state.flare = null;
    } else {
      state.waitingFlares--;
      state.flare = announcedFrom(flare.endTick);
    }
    return;
  }
  const { intervalMin, intervalMax } = VALUES.flares;
  const gap = secondsToTicks(intervalMin + nextFloat(state.random) * (intervalMax - intervalMin));
  state.flare = flareFrom(flare.endTick + gap, false, 'ordinary');
}

/** Whether a flare is under way in this tick. */
export function isFlareOn(state: MissionState): boolean {
  const { flare } = state;
  return flare !== null && state.tick >= flare.startTick && state.tick < flare.endTick;
}

/**
 * What fuel production is multiplied by in this tick, for every faction: the share in
 * VALUES for the strength of the flare that is on, and 1 outside one, with no step to take it back
 * (AC-ECO-005.3, 005.4, 007.1).
 */
export function flareFactor(state: MissionState): number {
  const { flare } = state;
  return flare && isFlareOn(state) ? flareValuesOf(flare.strength).fuelFraction : 1;
}

/** What the player is told about flares (AC-ECO-005.2). */
export type FlareStatus =
  | { phase: 'none' }
  /**
   * A great one is planned that hasn't been announced, with the whole seconds until it starts. The
   * player can always see that of a great one (AC-ECO-007.3), and never of any other.
   */
  | { phase: 'later'; seconds: number; strength: 'great' }
  /** The player was told, with the whole seconds until the flare starts. */
  | { phase: 'coming'; seconds: number; strength: FlareStrength }
  /** With the whole seconds until it ends. */
  | { phase: 'under way'; seconds: number; strength: FlareStrength };

export function flareStatus(state: MissionState): FlareStatus {
  if (!state.flare) return { phase: 'none' };
  const { startTick, endTick, told, strength } = state.flare;
  if (isFlareOn(state)) {
    const seconds = Math.ceil((endTick - state.tick) / TICK_RATE);
    return { phase: 'under way', seconds, strength };
  }
  const left = startTick - state.tick;
  if (left <= 0) return { phase: 'none' };
  const seconds = Math.ceil(left / TICK_RATE);
  if (told) return { phase: 'coming', seconds, strength };
  return strength === 'great' ? { phase: 'later', seconds, strength } : { phase: 'none' };
}

/** Whether the player was told of a flare that is coming, or one is under way. Patrols go to the shade later (D-60.16). */
export function isFlareTold(state: MissionState): boolean {
  const { phase } = flareStatus(state);
  return phase === 'coming' || phase === 'under way';
}

/**
 * How strongly the flare lights the map, from 0 to 1: it fades in at the start, holds,
 * and fades out at the end (AC-ECO-005.3), a great one more slowly (AC-ECO-007.5).
 */
export function flareLight(state: MissionState): number {
  if (!state.flare || !isFlareOn(state)) return 0;
  const { startTick, endTick, strength } = state.flare;
  const fade = secondsToTicks(flareValuesOf(strength).fade);
  return Math.min(1, (state.tick - startTick) / fade, (endTick - state.tick) / fade);
}

/**
 * Brings the flare that is next forward to start after `seconds` of mission time, for a
 * development scenario, because the real one comes after five minutes. Later flares come
 * as in a mission.
 */
export function bringFlareForward(
  state: MissionState,
  seconds: number,
  strength: FlareStrength = 'ordinary',
): void {
  state.flare = flareFrom(secondsToTicks(seconds), false, strength);
}

/**
 * Whether a flare would hurt a unit where it stands: a light one outside shelter (AC-ECO-006.1),
 * and never an animal (AC-WLD-001.3), workers (AC-UNT-018.1) or a unit of a side that has given up, which
 * can't take shelter any more (D-60.14).
 */
function isInTheOpen(state: MissionState, unit: Unit): boolean {
  if (!isFactionUnit(unit) || unit.workers || hasGivenUp(state, unit.faction)) return false;
  return armourOf(unit.type) === 'light' && !isInShelter(state.map, unit);
}

/**
 * Whether the flare under way is hurting this unit: only where the mission says that flares
 * hurt, only light armour, and never in shelter (AC-ECO-006.1 to 006.4).
 */
export function isHurtByFlare(state: MissionState, unit: Unit): boolean {
  return state.flaresHurtUnits && isFlareOn(state) && isInTheOpen(state, unit);
}

/**
 * How many of a faction's units the flare will hurt where they stand, from the announcement
 * to the end, so that the player can bring them to shelter in time. 0 where flares hurt nobody.
 */
export function unitsInTheOpen(state: MissionState, faction: Faction): number {
  if (!state.flaresHurtUnits || !isFlareTold(state)) return 0;
  let count = 0;
  for (const unit of state.units) {
    if (unit.faction === faction && unit.health > 0 && isInTheOpen(state, unit)) count++;
  }
  return count;
}

/**
 * Takes health from every light unit in the open for this tick of a flare. It never goes
 * below 0, it raises no event (AC-ECO-006.6), and a flare is too short to take a full unit's
 * health (AC-ECO-006.5). Must run after all that fires and before what is destroyed is removed.
 */
export function hurtUnitsInTheOpen(state: MissionState): void {
  // Decided once, because it is so for every unit alike.
  const { flare } = state;
  if (!state.flaresHurtUnits || !flare || !isFlareOn(state)) return;
  // Rounded, because hundreds of small steps add up to an error that shows: a squad with a
  // hair more than half its health has 3 soldiers and not 2.
  for (const unit of state.units) {
    if (!isInTheOpen(state, unit)) continue;
    const damage = flareDamageOf(state, unit.faction, flare.strength) / TICK_RATE;
    unit.health = Math.max(0, Math.round((unit.health - damage) * 1e6) / 1e6);
  }
}
