import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { TEST_MAP } from '../map/test-map';
import { createMission, tick } from '../mission';
import type { ScenarioUnit } from '../scenarios/scenario';
import type { Unit } from '../units/unit';
import type { UnitType } from '../values';

/** Far longer than any real duel takes, so reaching it means neither side can win. */
const MAX_DUEL_TICKS = secondsToTicks(600);

/** How many tiles apart the two groups stand: within range of every weapon. */
const DISTANCE = 2;

export interface DuelResult {
  /** The side with health left, or null if both fell on the same tick. */
  winner: Faction | null;
  /** How many ticks the fight took. */
  ticks: number;
  /** Blue's units, then red's, each in the order given. */
  units: Unit[];
}

/**
 * Runs a fight between two small groups that stand in range and don't move
 * (AC-UNT-005.2 to 005.4 and 007.2). Who fires at whom is decided by the attack system, as in
 * a mission.
 */
export function duel(blue: UnitType[], red: UnitType[], seed = 1): DuelResult {
  const group = (types: UnitType[], faction: Faction, dx: number): ScenarioUnit[] =>
    types.map((type, dy) => ({ type, faction, dx, dy }));
  const state = createMission({
    scenario: {
      name: 'duel',
      map: TEST_MAP,
      units: [...group(blue, 'blue', 0), ...group(red, 'red', DISTANCE)],
    },
    seed,
  });
  // Kept here, so that destroyed units are still in the result.
  const units = [...state.units];
  const standing = (faction: Faction) =>
    units.some((unit) => unit.faction === faction && unit.health > 0);

  while (state.tick < MAX_DUEL_TICKS) {
    tick(state);
    const blueStands = standing('blue');
    const redStands = standing('red');
    if (!blueStands || !redStands) {
      const winner = blueStands ? 'blue' : redStands ? 'red' : null;
      return { winner, ticks: state.tick, units };
    }
  }
  throw new Error(`Neither side can win: ${blue.join(', ')} against ${red.join(', ')}`);
}
