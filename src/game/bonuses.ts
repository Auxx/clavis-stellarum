/**
 * What research and boosts change in a mission (REQ-HUB-006, REQ-HUB-008). This says what a
 * value is for a side, and nothing else knows which bonuses there are. Whatever reads such a
 * value of a side asks here, not `VALUES`. Without a bonus, it is exactly the value there.
 *
 * What a mutation changes of a single unit is asked here too (REQ-UNT-013). Whoever has a unit at
 * hand asks for that unit, and not for its type and side.
 *
 * Nothing here allocates, because the renderer asks in every frame.
 */
import { secondsToTicks, TICK_RATE } from './clock';
import { type FlareStrength, flareValuesOf } from './economy/flare-strength';
import type { Side } from './faction';
import type { Unit } from './units/unit';
import { isInfantry } from './units/unit-traits';
import {
  type BuildingType,
  type Mutation,
  type UnitType,
  VALUES,
  type WeaponType,
  type WeaponValues,
} from './values';

export const BONUSES = [
  // Research.
  'flareProtection',
  'strongerWalls',
  'tougherInfantry',
  'sharperInfantry',
  'strongerTurrets',
  'productivePlants',
  'largerLoads',
  'fasterPumps',
  // Advanced research.
  'tougherVehicles',
  'fasterTraining',
  'tougherBuildings',
  'longerOvercharge',
  'betterRefining',
  'fasterHarvesters',
  // Boosts from the mini games.
  'supplyHack',
  'implantTuning',
  'gridRerouting',
  // Those of an upgraded building, in place of the ones above.
  'strongerSupplyHack',
  'strongerImplantTuning',
  'strongerGridRerouting',
] as const;
export type Bonus = (typeof BONUSES)[number];

/** The part of the mission state that holds what the player researched or won. */
export interface WithBonuses {
  bonuses: readonly Bonus[];
}

/** The only side that research and boosts count for. */
const PLAYER: Side = 'blue';

const FACTORS: Record<Bonus, number> = VALUES.bonuses;

/** What a bonus multiplies a value of a side by: 1 if the side doesn't have it. */
function factor(state: WithBonuses, bonus: Bonus, side: Side): number {
  return side === PLAYER && state.bonuses.includes(bonus) ? FACTORS[bonus] : 1;
}

/** What a boost multiplies by. The stronger one of an upgraded building is in place of the plain one. */
function boost(state: WithBonuses, plain: Bonus, stronger: Bonus, side: Side): number {
  const factorOfStronger = factor(state, stronger, side);
  return factorOfStronger === 1 ? factor(state, plain, side) : factorOfStronger;
}

/** Which types of unit are vehicles or robots. */
const IS_VEHICLE: Readonly<Record<UnitType, boolean>> = {
  rifleInfantry: false,
  rocketInfantry: false,
  mainTank: true,
  harvester: true,
  mobileCamp: true,
  scoutVehicle: true,
  repairBot: true,
  arcBot: true,
  mech: true,
  artillery: true,
  augmentedTrooper: false,
  tamedBeast: false,
  chimera: false,
  shieldCarrier: true,
  workers: false,
  nipper: false,
  slab: false,
};

/** The full health of a unit. */
export function unitHealthOf(state: WithBonuses, type: UnitType, side: Side): number {
  const { health } = VALUES.units[type];
  if (isInfantry(type)) return health * factor(state, 'tougherInfantry', side);
  return IS_VEHICLE[type] ? health * factor(state, 'tougherVehicles', side) : health;
}

/** The full health of a building. */
export function buildingHealthOf(state: WithBonuses, type: BuildingType, side: Side): number {
  const { health } = VALUES.buildings[type];
  return health * factor(state, type === 'wall' ? 'strongerWalls' : 'tougherBuildings', side);
}

/**
 * The damage of one shot of a weapon, before what its target takes of it. For a weapon with a
 * damage per second, it is the share that builds up between two shots.
 */
export function shotDamageOf(state: WithBonuses, weapon: WeaponType, side: Side): number {
  const values: WeaponValues = VALUES.weapons[weapon];
  let damage =
    'burst' in values
      ? values.damagePerShot
      : values.damagePerSecond * (secondsToTicks(values.timeBetweenShots) / TICK_RATE);
  if (isInfantry(weapon)) damage *= factor(state, 'sharperInfantry', side);
  // A gun turret is a building, so the boost for units isn't for it.
  if (weapon === 'gunTurret') damage *= factor(state, 'strongerTurrets', side);
  else damage *= boost(state, 'implantTuning', 'strongerImplantTuning', side);
  return damage;
}

/** The health a light unit in the open loses per second of a flare. */
export function flareDamageOf(
  state: WithBonuses,
  side: Side,
  strength: FlareStrength = 'ordinary',
): number {
  return flareValuesOf(strength).damagePerSecond * factor(state, 'flareProtection', side);
}

/** The substrate that makes a harvester full. */
export function harvesterLoadOf(state: WithBonuses, side: Side): number {
  return VALUES.economy.harvesterLoad * factor(state, 'largerLoads', side);
}

/** What the player gets for a load, as a share of it. The field gives the same either way. */
export function loadShareOf(state: WithBonuses, side: Side): number {
  return factor(state, 'betterRefining', side);
}

/** The substrate a harvester gathers in a tick. A larger load takes longer at this rate. */
export function gatheredPerTick(state: WithBonuses, side: Side): number {
  const { harvesterLoad, gatherTime } = VALUES.economy;
  const perTick = harvesterLoad / secondsToTicks(gatherTime);
  return perTick * boost(state, 'supplyHack', 'strongerSupplyHack', side);
}

/** The water one pump adds per second with all the fuel it needs. */
export function waterPerPumpOf(state: WithBonuses, side: Side): number {
  return VALUES.economy.waterPerPumpPerSecond * factor(state, 'fasterPumps', side);
}

/** The fuel a finished building produces outside a flare. */
export function fuelProducedBy(state: WithBonuses, type: BuildingType, side: Side): number {
  const { fuelProduced } = VALUES.buildings[type];
  return type === 'fuelPlant'
    ? fuelProduced * factor(state, 'productivePlants', side)
    : fuelProduced;
}

/** How many ticks a building takes to rise. */
export function constructionTicksOf(state: WithBonuses, type: BuildingType, side: Side): number {
  const speed = boost(state, 'gridRerouting', 'strongerGridRerouting', side);
  return secondsToTicks(VALUES.buildings[type].buildTime / speed);
}

/** What the speed at which a side's buildings make units is multiplied by. */
export function trainingSpeedOf(state: WithBonuses, side: Side): number {
  return factor(state, 'fasterTraining', side);
}

/** How long an overcharge lasts, in seconds. */
export function overchargeSecondsOf(state: WithBonuses, side: Side): number {
  return VALUES.overcharge.length * factor(state, 'longerOvercharge', side);
}

/** The speed of a unit, in tiles per second. */
export function unitSpeedOf(state: WithBonuses, type: UnitType, side: Side): number {
  const { speed } = VALUES.units[type];
  return type === 'harvester' ? speed * factor(state, 'fasterHarvesters', side) : speed;
}

/** What a mutation multiplies a value of a unit by: 1 if it doesn't have it. */
function mutationFactor({ living }: Pick<Unit, 'living'>, mutation: Mutation): number {
  return living?.mutations.includes(mutation) ? VALUES.mutations[mutation] : 1;
}

/** The full health of this unit, with its mutations. */
export function fullHealthOf(
  state: WithBonuses,
  unit: Pick<Unit, 'type' | 'faction' | 'living'>,
): number {
  return unitHealthOf(state, unit.type, unit.faction) * mutationFactor(unit, 'thickSkin');
}

/** The speed of this unit, in tiles per second, with its mutations. */
export function speedOf(
  state: WithBonuses,
  unit: Pick<Unit, 'type' | 'faction' | 'living'>,
): number {
  return unitSpeedOf(state, unit.type, unit.faction) * mutationFactor(unit, 'quickLegs');
}

/** What the damage of this unit's weapon is multiplied by for its mutations. */
export function damageFactorOf(unit: Pick<Unit, 'living'>): number {
  return mutationFactor(unit, 'strongMuscles');
}

/** What the health this unit gets back is multiplied by for its mutations. */
export function healingFactorOf(unit: Pick<Unit, 'living'>): number {
  return mutationFactor(unit, 'fastHealing');
}
