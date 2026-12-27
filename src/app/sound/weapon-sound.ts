import type { WeaponType } from '../../game/values';
import type { SoundName } from './sound-list';

/** The sound of each weapon. An augmented trooper fires the rifle of rifle infantry (AC-SND-001.6). */
export const WEAPON_SOUND: Readonly<Record<WeaponType, SoundName>> = {
  rifleInfantry: 'rifleInfantry',
  rocketInfantry: 'rocketInfantry',
  mainTank: 'mainTank',
  scoutVehicle: 'scoutVehicle',
  arcBot: 'arcBot',
  gunTurret: 'gunTurret',
  // Until it has a shot of its own, which plan 0.6.0-07 makes.
  artillery: 'mainTank',
  nipper: 'nipper',
  slab: 'slab',
  augmentedTrooper: 'rifleInfantry',
  // Until they have shots of their own, which plan 0.6.0-07 makes.
  mech: 'scoutVehicle',
  deployedMech: 'mainTank',
  // Until they have bites of their own, which plan 0.6.0-07 makes.
  tamedBeast: 'nipper',
  chimera: 'slab',
};
