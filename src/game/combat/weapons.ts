import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import { type UnitType, VALUES, WEAPON_TYPES, type WeaponType } from '../values';

/** The weapon of each unit, or null for one that can't fight (REQ-UNT-001). */
const UNIT_WEAPONS: Record<UnitType, WeaponType | null> = {
  rifleInfantry: 'rifleInfantry',
  rocketInfantry: 'rocketInfantry',
  mainTank: 'mainTank',
  harvester: null,
  mobileCamp: null,
  scoutVehicle: 'scoutVehicle',
  repairBot: null,
  nipper: 'nipper',
  slab: 'slab',
};

export function weaponOf(type: UnitType): WeaponType | null {
  return UNIT_WEAPONS[type];
}

/** The units whose weapon is on a turret. */
export type TurretedType = 'mainTank' | 'scoutVehicle';

/** Whether a unit's weapon turns apart from its hull, so that it can fire while it moves (AC-UNT-004.3). */
export function hasTurret(type: UnitType): type is TurretedType {
  return type === 'mainTank' || type === 'scoutVehicle';
}

/** The weapons that fire something. The others are bites, which show nothing in flight. */
export type FiringWeapon = Exclude<WeaponType, 'nipper' | 'slab'>;

export function isFiringWeapon(weapon: WeaponType): weapon is FiringWeapon {
  return weapon !== 'nipper' && weapon !== 'slab';
}

/** How far each weapon reaches, in tiles. */
export type WeaponRanges = Record<WeaponType, number>;

/** The ranges from `VALUES`, as a new object that may be changed. */
export function startingRanges(): WeaponRanges {
  const ranges = WEAPON_TYPES.map((weapon) => [weapon, VALUES.weapons[weapon].range]);
  return Object.fromEntries(ranges) as WeaponRanges;
}

/**
 * How far a weapon reaches in this mission. The game reads ranges only through this, because
 * the debug tools can change them (AC-APP-006.7).
 */
export function rangeOf(state: MissionState, weapon: WeaponType): number {
  return state.ranges[weapon];
}

/** How long a weapon takes to fire again. A weapon fires at a steady rate. */
export function ticksBetweenShots(weapon: WeaponType): number {
  return secondsToTicks(VALUES.weapons[weapon].timeBetweenShots);
}
