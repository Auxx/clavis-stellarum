import { secondsToTicks } from '../clock';
import { type UnitType, VALUES, type WeaponType } from '../values';

/** The weapon of each unit, or null for one that can't fight (REQ-UNT-001). */
const UNIT_WEAPONS: Record<UnitType, WeaponType | null> = {
  rifleInfantry: 'rifleInfantry',
  rocketInfantry: 'rocketInfantry',
  mainTank: 'mainTank',
  harvester: null,
  mobileCamp: null,
};

export function weaponOf(type: UnitType): WeaponType | null {
  return UNIT_WEAPONS[type];
}

/** How long a weapon takes to fire again. A weapon fires at a steady rate. */
export function ticksBetweenShots(weapon: WeaponType): number {
  return secondsToTicks(VALUES.weapons[weapon].timeBetweenShots);
}
