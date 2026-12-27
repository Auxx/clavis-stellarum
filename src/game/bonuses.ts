/**
 * What research and boosts change in a mission (REQ-HUB-006, REQ-HUB-008). This says what a
 * value is for a side, and nothing else knows which bonuses there are. Whatever reads such a
 * value of a side asks here, not `VALUES`. Without a bonus, it is exactly the value there.
 *
 * Nothing here allocates, because the renderer asks in every frame.
 */
import { secondsToTicks, TICK_RATE } from './clock';
import type { Side } from './faction';
import {
  type BuildingType,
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
  // Advanced research. What it changes comes with plan 0.6.0-09.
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

function isInfantry(type: UnitType | WeaponType): boolean {
  return type === 'rifleInfantry' || type === 'rocketInfantry' || type === 'augmentedTrooper';
}

/** The full health of a unit. */
export function unitHealthOf(state: WithBonuses, type: UnitType, side: Side): number {
  const { health } = VALUES.units[type];
  return isInfantry(type) ? health * factor(state, 'tougherInfantry', side) : health;
}

/** The full health of a building. */
export function buildingHealthOf(state: WithBonuses, type: BuildingType, side: Side): number {
  const { health } = VALUES.buildings[type];
  return type === 'wall' ? health * factor(state, 'strongerWalls', side) : health;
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
  else damage *= factor(state, 'implantTuning', side);
  return damage;
}

/** The health a light unit in the open loses per second of a flare. */
export function flareDamageOf(state: WithBonuses, side: Side): number {
  return VALUES.flares.damagePerSecond * factor(state, 'flareProtection', side);
}

/** The substrate that makes a harvester full. */
export function harvesterLoadOf(state: WithBonuses, side: Side): number {
  return VALUES.economy.harvesterLoad * factor(state, 'largerLoads', side);
}

/** The substrate a harvester gathers in a tick. A larger load takes longer at this rate. */
export function gatheredPerTick(state: WithBonuses, side: Side): number {
  const { harvesterLoad, gatherTime } = VALUES.economy;
  return (harvesterLoad / secondsToTicks(gatherTime)) * factor(state, 'supplyHack', side);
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
  return secondsToTicks(VALUES.buildings[type].buildTime / factor(state, 'gridRerouting', side));
}
