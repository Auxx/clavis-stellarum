import { ALL_UNIT_TYPES, type UnitType } from '../values';

/** How much room a unit takes, as the radius of a circle in tiles. _(My call.)_ */
export const UNIT_RADIUS: Record<UnitType, number> = {
  rifleInfantry: 0.4,
  rocketInfantry: 0.4,
  mainTank: 0.45,
  harvester: 0.5,
  mobileCamp: 0.6,
  scoutVehicle: 0.4,
  repairBot: 0.4,
  arcBot: 0.4,
  nipper: 0.3,
  slab: 0.65,
};

/** The largest radius of all, for finding every unit that could touch another. */
export const MAX_UNIT_RADIUS = Math.max(...ALL_UNIT_TYPES.map((type) => UNIT_RADIUS[type]));

/** How fast a unit turns, in radians per second. _(My call.)_ */
export const TURN_RATE: Record<UnitType, number> = {
  rifleInfantry: 12,
  rocketInfantry: 12,
  mainTank: 5,
  harvester: 4,
  mobileCamp: 3,
  scoutVehicle: 9,
  repairBot: 5,
  arcBot: 5,
  nipper: 14,
  slab: 3,
};
