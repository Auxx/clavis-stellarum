import { secondsToTicks, TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { nextFloat } from '../random';
import { VALUES } from '../values';

/**
 * When a flare starts and ends, in ticks: the one under way, or else the next one. The
 * flare is on from `startTick` up to, not including, `endTick`.
 */
export interface FlareSchedule {
  startTick: number;
  endTick: number;
}

/** The first flare, at the time in VALUES (AC-ECO-005.1). */
export function firstFlare(): FlareSchedule {
  const startTick = secondsToTicks(VALUES.flares.first);
  return { startTick, endTick: startTick + secondsToTicks(VALUES.flares.length) };
}

/** A flare that the script announced, with its whole warning before it (AC-TUT-001.7). */
function announcedFrom(tick: number): FlareSchedule {
  const startTick = tick + secondsToTicks(VALUES.flares.warning);
  return { startTick, endTick: startTick + secondsToTicks(VALUES.flares.length) };
}

/**
 * Announces a flare in a mission without random ones (AC-TUT-001.7). While another is
 * planned or under way, it waits until that one is over.
 */
export function announceFlare(state: MissionState): void {
  if (state.randomFlares) {
    throw new Error("A flare can't be announced in a mission with random flares");
  }
  if (state.flare) state.waitingFlares++;
  else state.flare = announcedFrom(state.tick);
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
  const { intervalMin, intervalMax, length } = VALUES.flares;
  const gap = secondsToTicks(intervalMin + nextFloat(state.random) * (intervalMax - intervalMin));
  flare.startTick = flare.endTick + gap;
  flare.endTick = flare.startTick + secondsToTicks(length);
}

function isOn(state: MissionState): boolean {
  const { flare } = state;
  return flare !== null && state.tick >= flare.startTick && state.tick < flare.endTick;
}

/**
 * What fuel production is multiplied by in this tick, for both factions: the share in
 * VALUES during a flare and 1 outside it, with no step to take it back (AC-ECO-005.3, 005.4).
 */
export function flareFactor(state: MissionState): number {
  return isOn(state) ? VALUES.flares.fuelFraction : 1;
}

/** What the player is told about flares (AC-ECO-005.2). */
export type FlareStatus =
  | { phase: 'none' }
  /** Within the warning time, with the whole seconds until the flare starts. */
  | { phase: 'coming'; seconds: number }
  /** With the whole seconds until it ends. */
  | { phase: 'under way'; seconds: number };

export function flareStatus(state: MissionState): FlareStatus {
  if (!state.flare) return { phase: 'none' };
  const { startTick, endTick } = state.flare;
  if (isOn(state))
    return { phase: 'under way', seconds: Math.ceil((endTick - state.tick) / TICK_RATE) };
  const left = startTick - state.tick;
  if (left > 0 && left <= secondsToTicks(VALUES.flares.warning)) {
    return { phase: 'coming', seconds: Math.ceil(left / TICK_RATE) };
  }
  return { phase: 'none' };
}

/**
 * How strongly the flare lights the map, from 0 to 1: it fades in at the start, holds,
 * and fades out at the end (AC-ECO-005.3).
 */
export function flareLight(state: MissionState): number {
  if (!state.flare || !isOn(state)) return 0;
  const fade = secondsToTicks(VALUES.flares.fade);
  const { startTick, endTick } = state.flare;
  return Math.min(1, (state.tick - startTick) / fade, (endTick - state.tick) / fade);
}
