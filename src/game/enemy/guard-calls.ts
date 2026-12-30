import { radarWorks } from '../buildings/radar';
import { TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';

/** Whether a radar has the groups of guards of its faction help each other (REQ-RAD-005). Plain data (A-1.13). */
export interface GuardCalls {
  /** Whose radar and guards. */
  faction: Faction;
  /** Whether the groups help each other now. */
  on: boolean;
  /** The first tick in which `on` may change again. */
  mayChangeAt: number;
}

export function createGuardCalls(faction: Faction): GuardCalls {
  return { faction, on: false, mayChangeAt: 0 };
}

/**
 * Turns the calls on while the radar works and off while it doesn't. A change counts at once, but there is
 * at most one a second, so that guards don't swing to and fro when the radar goes on and off with the fuel.
 */
export function updateGuardCalls(state: MissionState): void {
  const calls = state.guardCalls;
  if (!calls) return;
  const works = radarWorks(state, calls.faction);
  if (works === calls.on || state.tick < calls.mayChangeAt) return;
  calls.on = works;
  calls.mayChangeAt = state.tick + TICK_RATE;
}
