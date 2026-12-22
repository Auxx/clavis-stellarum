import type { Command } from '../commands';
import { type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';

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

/**
 * Runs `count` ticks in place with the scenario's script, in the same order as the
 * mission screen does. Calls `afterTick` between a tick and the script.
 */
export function runScenario(
  state: MissionState,
  { script }: Scenario,
  count: number,
  afterTick?: () => void,
): void {
  let commands = script?.(state) ?? [];
  for (let i = 0; i < count; i++) {
    tick(state, commands);
    afterTick?.();
    commands = script?.(state) ?? [];
  }
}
