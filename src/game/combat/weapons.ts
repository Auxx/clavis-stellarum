import { secondsToTicks } from '../clock';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import {
  type Burst,
  type ShellValues,
  type UnitType,
  VALUES,
  WEAPON_TYPES,
  type WeaponType,
  type WeaponValues,
} from '../values';

/** The weapon of each unit, or null for one that can't fight (REQ-UNT-001). A mech's is for walking. */
const UNIT_WEAPONS: Record<UnitType, WeaponType | null> = {
  rifleInfantry: 'rifleInfantry',
  rocketInfantry: 'rocketInfantry',
  mainTank: 'mainTank',
  harvester: null,
  mobileCamp: null,
  scoutVehicle: 'scoutVehicle',
  repairBot: null,
  arcBot: 'arcBot',
  mech: 'mech',
  artillery: 'artillery',
  augmentedTrooper: 'augmentedTrooper',
  tamedBeast: 'tamedBeast',
  chimera: 'chimera',
  shieldCarrier: null,
  workers: null,
  nipper: 'nipper',
  slab: 'slab',
};

/** By unit and not by type, because a mech has another weapon once it is deployed (AC-UNT-011.5). */
export function weaponOf(unit: Pick<Unit, 'type' | 'deployed'>): WeaponType | null {
  return unit.deployed ? 'deployedMech' : UNIT_WEAPONS[unit.type];
}

/**
 * Whether a unit's weapon turns apart from its hull, so that it can fire while it moves
 * (AC-UNT-004.3). That of a mech does once it is deployed, and then it doesn't move.
 */
export function hasTurret({ type, deployed }: Pick<Unit, 'type' | 'deployed'>): boolean {
  return type === 'mainTank' || type === 'scoutVehicle' || deployed !== undefined;
}

/** The weapons that fire something. The others are bites, which show nothing in flight. */
export type FiringWeapon = Exclude<WeaponType, Bite>;
type Bite = 'tamedBeast' | 'chimera' | 'nipper' | 'slab';

const BITES: readonly WeaponType[] = ['tamedBeast', 'chimera', 'nipper', 'slab'] satisfies Bite[];

export function isFiringWeapon(weapon: WeaponType): weapon is FiringWeapon {
  return !BITES.includes(weapon);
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

/** How near a target may be. 0 for a weapon that fires at whoever is beside it (AC-UNT-012.2). */
export function shortestRangeOf(weapon: WeaponType): number {
  const values: WeaponValues = VALUES.weapons[weapon];
  return values.shortestRange ?? 0;
}

/** How the shells of a weapon fly and land, or null for one that hits at once. */
export function shellOf(weapon: WeaponType): ShellValues | null {
  const values: WeaponValues = VALUES.weapons[weapon];
  return values.shell ?? null;
}

/** How long a weapon takes to fire again, or in a burst, to fire the next shot of it. */
export function ticksBetweenShots(weapon: WeaponType): number {
  return secondsToTicks(VALUES.weapons[weapon].timeBetweenShots);
}

/** How a weapon fires in bursts, or null for one that fires at a steady rate. */
export function burstOf(weapon: WeaponType): Burst | null {
  const values: WeaponValues = VALUES.weapons[weapon];
  return 'burst' in values ? values.burst : null;
}

type Loading = Pick<Unit, 'nextShotTick' | 'burstShotsLeft'>;

/** Whether a unit is in the middle of a burst, with shots left. */
export function isInBurst({ burstShotsLeft }: Pick<Unit, 'burstShotsLeft'>): boolean {
  return burstShotsLeft !== undefined && burstShotsLeft > 0;
}

/** Whether a unit can fire, or go on with its burst, and isn't recharging (AC-UNT-009.1). */
export function isCharged(unit: Loading, tick: number): boolean {
  return isInBurst(unit) || tick >= unit.nextShotTick;
}

/** Notes that a unit has just fired, so that it has to wait for its next shot. */
export function reload(shooter: Loading, weapon: WeaponType, tick: number): void {
  const burst = burstOf(weapon);
  if (burst) {
    const left = (isInBurst(shooter) ? (shooter.burstShotsLeft as number) : burst.shots) - 1;
    shooter.burstShotsLeft = left;
    if (left === 0) {
      recharge(shooter, burst, tick);
      return;
    }
  }
  shooter.nextShotTick = tick + ticksBetweenShots(weapon);
}

/**
 * Ends the burst of a unit that had nothing to fire at when its next shot was due. It then
 * recharges as after a whole one (AC-UNT-009.2).
 */
export function endBurst(shooter: Loading, weapon: WeaponType, tick: number): void {
  const burst = burstOf(weapon);
  if (burst && isInBurst(shooter) && tick >= shooter.nextShotTick) recharge(shooter, burst, tick);
}

function recharge(shooter: Loading, { rechargeTime }: Burst, tick: number): void {
  shooter.burstShotsLeft = 0;
  shooter.nextShotTick = tick + secondsToTicks(rechargeTime);
}
