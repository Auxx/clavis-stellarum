import { createMission, type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import type { Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';

/**
 * A mission without units on a map drawn as text, for tests. The map needs a `B` and an `R`.
 * Everyone sees all of it, so that tests of other rules needn't think of vision.
 */
export function missionOn(...rows: string[]): MissionState {
  return createMission({
    scenario: { name: 'test', map: { name: 'test', rows }, units: [], uncovered: true },
    seed: 1,
  });
}

/** The same, but each faction sees only what its units and buildings can see. */
export function coveredMissionOn(...rows: string[]): MissionState {
  return createMission({
    scenario: { name: 'test', map: { name: 'test', rows }, units: [] },
    seed: 1,
  });
}

/** Runs ticks until every unit stands still where it means to, and returns how many it took. */
export function runUntilStill(state: MissionState, limit: number): number {
  for (let ticks = 1; ticks <= limit; ticks++) {
    tick(state);
    if (
      state.units.every(
        (unit) =>
          unit.travel === null &&
          unit.order === null &&
          Math.hypot(unit.x - unit.prevX, unit.y - unit.prevY) < 1e-6,
      )
    ) {
      return ticks;
    }
  }
  const busy = state.units.filter((unit) => unit.travel !== null).map((unit) => unit.id);
  throw new Error(`still moving after ${limit} ticks: ${busy.join(', ')}`);
}

/** The deepest overlap between any two units, in tiles. 0 if none overlap. */
export function deepestOverlap(units: readonly Unit[]): number {
  let deepest = 0;
  units.forEach((a, i) => {
    for (const b of units.slice(i + 1)) {
      const apart = UNIT_RADIUS[a.type] + UNIT_RADIUS[b.type];
      deepest = Math.max(deepest, apart - Math.hypot(a.x - b.x, a.y - b.y));
    }
  });
  return deepest;
}

export function isOnFreeTile(state: MissionState, unit: Unit): boolean {
  return !isBlocked(state.blocked, Math.floor(unit.x), Math.floor(unit.y));
}
