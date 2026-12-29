import type { UnitType } from '../../game/values';

/** What a unit is to the ear (AC-SND-001.1, 001.2). */
export type UnitKind = 'infantry' | 'vehicle' | 'robot' | 'animal';

export const UNIT_KIND: Readonly<Record<UnitType, UnitKind>> = {
  rifleInfantry: 'infantry',
  rocketInfantry: 'infantry',
  mainTank: 'vehicle',
  harvester: 'vehicle',
  mobileCamp: 'vehicle',
  scoutVehicle: 'vehicle',
  repairBot: 'robot',
  arcBot: 'robot',
  mech: 'robot',
  artillery: 'vehicle',
  nipper: 'animal',
  slab: 'animal',
  augmentedTrooper: 'infantry',
  tamedBeast: 'animal',
  chimera: 'animal',
  shieldCarrier: 'vehicle',
  workers: 'infantry',
};
