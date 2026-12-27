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
  mech: 'mech',
  deployedMech: 'deployedMech',
  artillery: 'artillery',
  nipper: 'nipper',
  slab: 'slab',
  augmentedTrooper: 'rifleInfantry',
  tamedBeast: 'tamedBeast',
  chimera: 'chimera',
};
