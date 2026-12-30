import { radarWorks } from '../buildings/radar';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { flareValuesOf } from './flare-strength';

/** Whose radar counts. El Mandato are told nothing. */
const PLAYER: Faction = 'blue';

/**
 * Whether the player has to be told of the next flare now: at the usual time before it, or earlier
 * while a radar works (REQ-RAD-004). Never true again once they were told.
 */
export function isTimeToTell(state: MissionState): boolean {
  const { flare, tick } = state;
  if (!flare || flare.told) return false;
  const { warning, radarWarning } = flareValuesOf(flare.strength);
  const left = flare.startTick - tick;
  if (left <= secondsToTicks(warning)) return true;
  return left <= secondsToTicks(radarWarning) && radarWorks(state, PLAYER);
}

/** The player knows of the next flare from now on, whatever happens to the radar. */
export function tellOfFlare({ flare }: MissionState): void {
  if (flare) flare.told = true;
}

/**
 * Tells the player of a flare that comes by itself when it is time. The others are told by the
 * script of their mission, because what people say goes with it. Run it every tick.
 */
export function tellOfRandomFlares(state: MissionState): void {
  if (state.randomFlares && isTimeToTell(state)) tellOfFlare(state);
}
