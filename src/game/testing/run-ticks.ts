import { type MissionState, tick } from '../mission';

/** Runs `count` ticks in place, for tests that need mission time to pass. */
export function runTicks(state: MissionState, count: number): void {
  for (let i = 0; i < count; i++) {
    tick(state);
  }
}
