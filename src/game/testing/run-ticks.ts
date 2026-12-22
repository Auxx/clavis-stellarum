import type { Command } from '../commands';
import { type MissionState, tick } from '../mission';

/** A command and the number of the tick that applies it. The first tick is 1. */
export interface CommandAtTick {
  tick: number;
  command: Command;
}

/**
 * Runs `count` ticks in place, for tests that need mission time to pass. Applies each
 * command at its tick, and those of the same tick in the order of the list.
 */
export function runTicks(
  state: MissionState,
  count: number,
  commands: readonly CommandAtTick[] = [],
): void {
  for (let i = 0; i < count; i++) {
    const next = state.tick + 1;
    tick(
      state,
      commands.filter((entry) => entry.tick === next).map(({ command }) => command),
    );
  }
}
