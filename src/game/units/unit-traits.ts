import { targetKindOf } from '../combat/damage';
import type { Side } from '../faction';
import type { MissionState } from '../mission';
import type { UnitType, WeaponType } from '../values';

/** Whether it is a squad of soldiers, or the weapon of one. */
export function isInfantry(type: UnitType | WeaponType): boolean {
  return type === 'rifleInfantry' || type === 'rocketInfantry' || type === 'augmentedTrooper';
}

/** Whether it is a living thing, or a squad of people, and not a machine. */
export function isAlive(type: UnitType): boolean {
  return targetKindOf(type) === 'infantry' || type === 'chimera' || type === 'slab';
}

/** Whether it is a showpiece, of which a side has at most one at a time (D-8.7). */
export function isShowpiece(type: UnitType): boolean {
  return type === 'chimera';
}

/** Whether a side has a showpiece on the map, so that it can't get another. */
export function hasShowpiece({ units }: Pick<MissionState, 'units'>, side: Side): boolean {
  return units.some(({ type, faction, health }) => {
    return faction === side && health > 0 && isShowpiece(type);
  });
}
