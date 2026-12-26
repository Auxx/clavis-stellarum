import { flareFactor, isFlareOn } from '../economy/flares';
import { fuelBalance } from '../economy/fuel';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { ownsFinished } from './availability';
import { buildingsOf } from './queries';

/**
 * Whether a faction has a radar that works: a finished one, with all the fuel that the faction
 * needs, and no flare (AC-RAD-001.2). It works or it doesn't, and never at a lower speed (D-50.4).
 */
export function radarWorks(state: MissionState, faction: Faction): boolean {
  if (isFlareOn(state) || !ownsFinished(state, faction, 'radar')) return false;
  const { efficiency } = fuelBalance(state, buildingsOf(state, faction), flareFactor(state));
  return efficiency >= 1;
}
