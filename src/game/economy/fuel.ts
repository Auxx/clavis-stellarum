import { fuelProducedBy, type WithBonuses } from '../bonuses';
import { buildingsOf } from '../buildings/queries';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { type BuildingType, VALUES } from '../values';
import { flareFactor } from './flares';

/** A building as the fuel rules see it. Only finished buildings produce or need fuel (D-7.7). */
export interface FuelBuilding {
  type: BuildingType;
  faction: Faction;
  finished: boolean;
}

/** One faction's fuel. Fuel is not stored, so this is a level, not an amount (D-7.1). */
export interface FuelBalance {
  production: number;
  need: number;
  /** The share of the need that is covered, from 0 to 1. Buildings work at this speed. */
  efficiency: number;
}

/**
 * The fuel balance of one faction's buildings. The production factor is 1 except
 * during a flare (REQ-ECO-005), and it scales production only.
 */
export function fuelBalance(
  state: WithBonuses,
  buildings: readonly FuelBuilding[],
  productionFactor: number,
): FuelBalance {
  let fullProduction = 0;
  let need = 0;
  for (const building of buildings) {
    if (!building.finished) {
      continue;
    }
    const values = VALUES.buildings[building.type];
    fullProduction += fuelProducedBy(state, building.type, building.faction);
    need += values.fuelNeeded;
  }
  const production = fullProduction * productionFactor;
  // With no need, production covers everything, so the efficiency is 1.
  const efficiency = need === 0 ? 1 : Math.min(1, production / need);
  return { production, need, efficiency };
}

/**
 * What the fuel production of a faction is multiplied by in this tick. The one place that says what
 * cuts it.
 */
export function productionFactorOf(state: MissionState, faction: Faction): number {
  const surge = state.surges[faction];
  // Nothing works in a blackout, however many plants there are (AC-BLD-008.7).
  if (surge?.kind === 'blackout' && state.tick < surge.endTick) return 0;
  return flareFactor(state);
}

/**
 * The fuel of a faction in this tick, a flare or a blackout included. Whatever wants to know how its buildings
 * work asks here. `own` is all of its buildings, for a caller that has them already.
 */
export function factionFuel(
  state: MissionState,
  faction: Faction,
  own: readonly FuelBuilding[] = buildingsOf(state, faction),
): FuelBalance {
  return fuelBalance(state, own, productionFactorOf(state, faction));
}

/**
 * Whether gun turrets fire. They stop when less than half the need is covered
 * (AC-ECO-004.4). With no need, they always fire. Broadcast towers go by the same (AC-BLD-007.3).
 */
export function turretsActive(balance: FuelBalance): boolean {
  // Doubling the production avoids dividing, so exactly half is reliably true.
  return balance.need === 0 || balance.production * 2 >= balance.need;
}
