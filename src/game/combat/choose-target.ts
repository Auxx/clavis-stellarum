import { type Building, distanceToBuilding } from '../buildings/building';
import type { Side } from '../faction';
import type { MissionState } from '../mission';
import { queryRadius } from '../spatial-grid';
import { isCalm, isUnit, type Unit } from '../units/unit';
import type { UnitIndex } from '../units/unit-index';
import type { BuildingType, WeaponType } from '../values';
import { canSee } from '../vision';
import { damagePerShot, damageToUnit } from './damage';
import { rangeOf } from './weapons';

// Scratch space, not mission state.
const nearby: number[] = [];

/** What picks a target: a unit, or a gun turret, which fires from the middle of its tile. */
export type Shooter = Pick<Unit, 'x' | 'y' | 'faction' | 'grazing' | 'calm'>;

/** Whether a side may never fire at an enemy building of a type, told to or not (AC-ENC-004.4). */
export function isSpared(
  { spared }: Pick<MissionState, 'spared'>,
  side: Side,
  type: BuildingType,
): boolean {
  return side === 'blue' && spared.includes(type);
}

/**
 * Whether a shooter may fire at a target on its own: an enemy that it can see and that still
 * stands. A calm animal is nobody's enemy, and has none (AC-WLD-003.2, AC-WLD-005.3), and neither is
 * a building that the mission has the player spare.
 */
export function canTarget(state: MissionState, shooter: Shooter, target: Unit | Building): boolean {
  return (
    target.faction !== shooter.faction &&
    target.health > 0 &&
    !isCalm(shooter) &&
    !(isUnit(target) ? isCalm(target) : isSpared(state, shooter.faction, target.type)) &&
    canSee(state, shooter.faction, target)
  );
}

/**
 * The enemy in range that a shooter fires at when nobody has told it what to fire at:
 * the unit it does most damage to, and the nearest of those (AC-UNT-004.4). Of two that
 * are exactly as good, the one with the lower id, so that the layout of the grid doesn't
 * decide. Enemy units in range always come before enemy buildings, so a building is only
 * chosen when no unit is, and never by a weapon that does no damage to buildings, such as
 * a gun turret's. An enemy wall comes last of all: only when nothing else is in range
 * (AC-BLD-006.6). The index must be up to date.
 */
export function chooseTarget(
  state: MissionState,
  index: UnitIndex,
  shooter: Shooter,
  weapon: WeaponType,
): Unit | Building | undefined {
  const range = rangeOf(state, weapon);
  queryRadius(index.grid, shooter.x, shooter.y, range, nearby);
  let best: Unit | undefined;
  let bestDamage = 0;
  let bestDistance = Infinity;
  for (const id of nearby) {
    const target = index.byId.get(id) as Unit;
    if (!canTarget(state, shooter, target)) continue;
    const distance = (target.x - shooter.x) ** 2 + (target.y - shooter.y) ** 2;
    const damage = damageToUnit(state, weapon, shooter.faction, target);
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
  return best ?? chooseBuilding(state, shooter, weapon, range);
}

/**
 * The nearest enemy building with an edge in range, or the lower id of two equally near. A wall
 * only if there is no other building. One pass, and nothing is allocated, because every
 * shooter asks every tick.
 */
function chooseBuilding(
  state: MissionState,
  shooter: Shooter,
  weapon: WeaponType,
  range: number,
): Building | undefined {
  if (damagePerShot(state, weapon, shooter.faction, 'building') === 0) return undefined;
  let best: Building | undefined;
  let bestDistance = Infinity;
  let bestWall: Building | undefined;
  let bestWallDistance = Infinity;
  for (const building of state.buildings) {
    const distance = distanceToBuilding(building, shooter);
    const isWall = building.type === 'wall';
    if (distance > range || distance > (isWall ? bestWallDistance : bestDistance)) continue;
    const held = isWall ? bestWall : best;
    if (distance === (isWall ? bestWallDistance : bestDistance) && held && held.id < building.id) {
      continue;
    }
    // Last, because most buildings are out of range, and asking what is in sight costs more.
    if (!canTarget(state, shooter, building)) continue;
    if (isWall) {
      bestWall = building;
      bestWallDistance = distance;
    } else {
      best = building;
      bestDistance = distance;
    }
  }
  return best ?? bestWall;
}
