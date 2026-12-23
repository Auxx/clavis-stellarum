import { buildingsOf } from '../buildings/queries';
import { TICK_RATE } from '../clock';
import { type Faction, FACTIONS } from '../faction';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { flareFactor } from './flares';
import { fuelBalance } from './fuel';

/** Rounding must not keep a whole unit of water from counting. */
const CRUMB = 1e-9;

/**
 * The water a faction's finished pumps add per second at this moment, at the rate in
 * `VALUES` scaled by the fuel efficiency, a flare included (AC-ECO-003.3, AC-ECO-004.3).
 * It is 0 if they stand still for lack of fuel, and undefined without a finished pump.
 */
export function waterPerSecond(state: MissionState, faction: Faction): number | undefined {
  const buildings = buildingsOf(state, faction);
  let pumps = 0;
  for (const building of buildings) {
    if (building.type === 'waterPump' && building.finished && building.health > 0) pumps++;
  }
  if (pumps === 0) return undefined;
  const { efficiency } = fuelBalance(buildings, flareFactor(state));
  return pumps * VALUES.economy.waterPerPumpPerSecond * efficiency;
}

/**
 * Lets each faction's finished pumps add water, at `waterPerSecond` (AC-ECO-003.1). A
 * pump never runs dry, and a destroyed one adds nothing (AC-ECO-003.2). Stored water
 * stays whole: what is pumped beyond that waits in `pumpedWater` for the next ticks, so
 * none is lost.
 */
export function pumpWater(state: MissionState): void {
  for (const faction of FACTIONS) {
    const rate = waterPerSecond(state, faction);
    if (rate === undefined) continue;
    const pumped = state.pumpedWater[faction] + rate / TICK_RATE;
    const whole = Math.floor(pumped + CRUMB);
    state.resources[faction].water += whole;
    state.pumpedWater[faction] = Math.max(0, pumped - whole);
  }
}
