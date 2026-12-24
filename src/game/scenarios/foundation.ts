import { FOUNDATION_MAP } from '../map/foundation-map';
import type { Scenario } from './scenario';

/**
 * Mission 3 of the Hartmann-Valois campaign, "Foundation" (REQ-TUT-004). To play it outside the
 * campaign, start it with `?scenario=foundation`.
 */
export const FOUNDATION: Scenario = {
  name: 'foundation',
  map: FOUNDATION_MAP,
  story: 'foundation',
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: -2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
    { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: 2 },
    { type: 'repairBot', faction: 'blue', dx: 0, dy: -2 },
    // Beside the larger field.
    { type: 'slab', faction: 'wildlife', dx: 43, dy: 4, angle: Math.PI },
  ],
  flares: 'announced',
  flaresHurtUnits: true,
  harvestingDrawsPacks: true,
  canMake: {
    buildings: ['fuelPlant', 'substrateRefinery', 'waterPump', 'barracks', 'gunTurret', 'wall'],
    units: ['rifleInfantry', 'rocketInfantry'],
  },
};
