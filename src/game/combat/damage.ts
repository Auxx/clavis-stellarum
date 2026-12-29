import { shotDamageOf, type WithBonuses } from '../bonuses';
import type { Building } from '../buildings/building';
import type { Side } from '../faction';
import type { Unit } from '../units/unit';
import { type TargetKind, type UnitType, VALUES, type WeaponType } from '../values';
import { hitUnit, type ShieldCover } from './shields';
import { reload, shellOf, weaponOf } from './weapons';

export type Armour = 'light' | 'heavy';

/**
 * Infantry, workers, scout vehicles, artillery, bots, tamed beasts and nippers are lightly armoured, and other
 * vehicles, mechs, chimeras and slabs heavily (REQ-UNT-001, REQ-UNT-014 to 017, REQ-WLD-002, 003).
 */
const UNIT_ARMOUR: Record<UnitType, Armour> = {
  rifleInfantry: 'light',
  rocketInfantry: 'light',
  mainTank: 'heavy',
  harvester: 'heavy',
  mobileCamp: 'heavy',
  scoutVehicle: 'light',
  repairBot: 'light',
  arcBot: 'light',
  mech: 'heavy',
  artillery: 'light',
  augmentedTrooper: 'light',
  tamedBeast: 'light',
  chimera: 'heavy',
  shieldCarrier: 'heavy',
  workers: 'light',
  nipper: 'light',
  slab: 'heavy',
};

/** Light armour is not enough to know the damage: weapons tell these apart (D-33.3). */
const UNIT_TARGET_KIND: Record<UnitType, TargetKind> = {
  rifleInfantry: 'infantry',
  rocketInfantry: 'infantry',
  mainTank: 'heavy',
  harvester: 'heavy',
  mobileCamp: 'heavy',
  scoutVehicle: 'lightVehicle',
  repairBot: 'lightVehicle',
  arcBot: 'lightVehicle',
  mech: 'heavy',
  artillery: 'lightVehicle',
  augmentedTrooper: 'infantry',
  tamedBeast: 'infantry',
  chimera: 'heavy',
  shieldCarrier: 'heavy',
  workers: 'infantry',
  nipper: 'infantry',
  slab: 'heavy',
};

export function armourOf(type: UnitType): Armour {
  return UNIT_ARMOUR[type];
}

export function targetKindOf(type: UnitType): TargetKind {
  return UNIT_TARGET_KIND[type];
}

/**
 * What a unit counts as for a weapon: its own kind, but a deployed mech counts as a building for one
 * that fires shells, from the moment it takes its tile (AC-UNT-012.5).
 */
export function targetKindFor(
  weapon: WeaponType,
  { type, deployed }: Pick<Unit, 'type' | 'deployed'>,
): TargetKind {
  return deployed && shellOf(weapon) ? 'building' : targetKindOf(type);
}

/**
 * The damage of one shot at a kind of target (AC-UNT-005.1). It doesn't depend on the
 * shooter's health (AC-UNT-002.3).
 */
export function damagePerShot(
  state: WithBonuses,
  weapon: WeaponType,
  side: Side,
  targetKind: TargetKind,
): number {
  const { damageMultiplier } = VALUES.weapons[weapon];
  return shotDamageOf(state, weapon, side) * damageMultiplier[targetKind];
}

/** The damage of one shot at a unit: none to the shooter's own faction (AC-UNT-004.5). */
export function damageToUnit(
  state: WithBonuses,
  weapon: WeaponType,
  shooterFaction: Side,
  target: Unit,
): number {
  if (target.faction === shooterFaction) return 0;
  return damagePerShot(state, weapon, shooterFaction, targetKindFor(weapon, target));
}

/**
 * Takes the damage of one shot off a building's health: none from the building's own
 * faction (AC-UNT-004.5). At zero health it is removed at the end of the tick. The damage is
 * multiplied by `factor`, which a broadcast tower (AC-BLD-007.2) or strong muscles raise.
 */
export function damageBuilding(
  state: WithBonuses,
  weapon: WeaponType,
  shooterFaction: Side,
  target: Building,
  factor = 1,
): void {
  if (target.faction === shooterFaction) return;
  const damage = damagePerShot(state, weapon, shooterFaction, 'building') * factor;
  target.health = Math.max(0, target.health - damage);
}

/**
 * Fires one shot at a unit on this tick, if the shooter has a loaded weapon and
 * the target is not of its own faction. Says whether a shot was fired. Whether
 * the target is in range, and whether both still have health, is for the caller
 * to check. The damage is multiplied by `factor`, as in `damageBuilding`, and `cover` may stop it.
 */
export function fireAt(
  state: WithBonuses & { tick: number },
  shooter: Unit,
  target: Unit,
  factor = 1,
  cover: ShieldCover | null = null,
): boolean {
  const { tick } = state;
  const weapon = weaponOf(shooter);
  if (weapon === null || target.faction === shooter.faction || tick < shooter.nextShotTick) {
    return false;
  }
  const damage = damageToUnit(state, weapon, shooter.faction, target) * factor;
  hitUnit(target, damage, cover);
  reload(shooter, weapon, tick);
  return true;
}
