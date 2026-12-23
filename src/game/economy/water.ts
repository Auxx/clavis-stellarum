import { buildingsOf } from '../buildings/queries';
import { TICK_RATE } from '../clock';
import { FACTIONS } from '../faction';
import type { MissionState } from '../mission';
import { VALUES } from '../values';
import { flareFactor } from './flares';
import { fuelBalance } from './fuel';

/** Rounding must not keep a whole unit of water from counting. */
const CRUMB = 1e-9;

/**
 * Lets each faction's finished pumps add water, at the rate in `VALUES` scaled by the
 * fuel efficiency (AC-ECO-003.1, AC-ECO-004.3). A pump never runs dry, and a destroyed
 * one adds nothing (AC-ECO-003.2). Stored water stays whole: what is pumped beyond that
 * waits in `pumpedWater` for the next ticks, so none is lost.
 */
export function pumpWater(state: MissionState): void {
  for (const faction of FACTIONS) {
    const buildings = buildingsOf(state, faction);
    let pumps = 0;
    for (const building of buildings) {
      if (building.type === 'waterPump' && building.finished && building.health > 0) pumps++;
    }
    if (pumps === 0) continue;
    const { efficiency } = fuelBalance(buildings, flareFactor(state));
    const pumped =
      state.pumpedWater[faction] +
      (pumps * VALUES.economy.waterPerPumpPerSecond * efficiency) / TICK_RATE;
    const whole = Math.floor(pumped + CRUMB);
    state.resources[faction].water += whole;
    state.pumpedWater[faction] = Math.max(0, pumped - whole);
  }
}
