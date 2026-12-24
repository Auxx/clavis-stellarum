import { ARRIVAL_FEE_MAP } from '../map/arrival-fee-map';
import type { Scenario } from './scenario';

/**
 * Mission 1 of the Hartmann-Valois campaign, "Arrival fee" (REQ-TUT-002). Until the campaign
 * leads to it (plan 0.3.0-19), start it with `?scenario=arrival-fee`.
 */
export const ARRIVAL_FEE: Scenario = {
  name: 'arrival-fee',
  map: ARRIVAL_FEE_MAP,
  story: 'arrivalFee',
  units: [
    { type: 'scoutVehicle', faction: 'blue', dx: 1, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: -1, dy: -1 },
    { type: 'rifleInfantry', faction: 'blue', dx: -1, dy: 1 },
  ],
  flares: 'announced',
  flaresHurtUnits: true,
  canMake: { buildings: [], units: [] },
};
