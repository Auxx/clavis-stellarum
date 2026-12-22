import type { MissionState } from '../mission';
import { queryRadius } from '../spatial-grid';
import type { Unit } from '../units/unit';
import type { UnitIndex } from '../units/unit-index';
import { VALUES, type WeaponType } from '../values';
import { canSee } from './can-see';
import { damageToUnit } from './damage';

// Scratch space, not mission state.
const nearby: number[] = [];

/** Whether a unit may fire at another on its own: an enemy that it can see and that still stands. */
export function canTarget(state: MissionState, shooter: Unit, target: Unit): boolean {
  return (
    target.faction !== shooter.faction &&
    target.health > 0 &&
    canSee(state, shooter.faction, target)
  );
}

/**
 * The enemy in range that a unit fires at when nobody has told it what to fire at: the
 * one it does most damage to, and the nearest of those (AC-UNT-004.4). Of two that are
 * exactly as good, the one with the lower id, so that the layout of the grid doesn't
 * decide. The index must be up to date.
 */
export function chooseTarget(
  state: MissionState,
  index: UnitIndex,
  shooter: Unit,
  weapon: WeaponType,
): Unit | undefined {
  queryRadius(index.grid, shooter.x, shooter.y, VALUES.weapons[weapon].range, nearby);
  let best: Unit | undefined;
  let bestDamage = 0;
  let bestDistance = Infinity;
  for (const id of nearby) {
    const target = index.byId.get(id) as Unit;
    if (!canTarget(state, shooter, target)) continue;
    const distance = (target.x - shooter.x) ** 2 + (target.y - shooter.y) ** 2;
    const damage = damageToUnit(weapon, shooter.faction, target);
    if (damage < bestDamage) continue;
    if (
      damage === bestDamage &&
      (distance > bestDistance || (distance === bestDistance && best && best.id < id))
    ) {
      continue;
    }
    best = target;
    bestDamage = damage;
    bestDistance = distance;
  }
  return best;
}
