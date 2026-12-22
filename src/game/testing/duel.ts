import { secondsToTicks } from '../clock';
import { damageToUnit, fireAt } from '../combat/damage';
import { weaponOf } from '../combat/weapons';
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
 * (AC-UNT-005.2 to 005.4). Each unit fires at the enemy it does most damage to.
 * Everyone alive at the start of a tick fires on it, so the order of the units
 * never decides a fight.
 */
export function duel(blue: UnitType[], red: UnitType[]): DuelResult {
  const group = (types: UnitType[], faction: Faction, dx: number): ScenarioUnit[] =>
    types.map((type, dy) => ({ type, faction, dx, dy }));
  const state = createMission({
    scenario: {
      name: 'duel',
      map: TEST_MAP,
      units: [...group(blue, 'blue', 0), ...group(red, 'red', DISTANCE)],
    },
    seed: 1,
  });
  // Kept here, so that destroyed units are still in the result.
  const units = [...state.units];
  const standing = (faction: Faction) =>
    units.some((unit) => unit.faction === faction && unit.health > 0);

  while (state.tick < MAX_DUEL_TICKS) {
    tick(state);
    const alive = units.filter((unit) => unit.health > 0);
    for (const shooter of alive) {
      const target = bestTarget(shooter, alive);
      if (target) fireAt(state.tick, shooter, target);
    }
    const blueStands = standing('blue');
    const redStands = standing('red');
    if (!blueStands || !redStands) {
      const winner = blueStands ? 'blue' : redStands ? 'red' : null;
      return { winner, ticks: state.tick, units };
    }
  }
  throw new Error(`Neither side can win: ${blue.join(', ')} against ${red.join(', ')}`);
}

/** The enemy the shooter does most damage to, the first of them if several are equal. */
function bestTarget(shooter: Unit, units: Unit[]): Unit | undefined {
  const weapon = weaponOf(shooter.type);
  if (weapon === null) return undefined;
  let best: Unit | undefined;
  let bestDamage = 0;
  for (const unit of units) {
    const damage = damageToUnit(weapon, shooter.faction, unit);
    if (damage > bestDamage) {
      best = unit;
      bestDamage = damage;
    }
  }
  return best;
}
