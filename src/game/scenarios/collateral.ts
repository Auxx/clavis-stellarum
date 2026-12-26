import { COLLATERAL_MAP, RIDGE, TOWER } from '../map/collateral-map';
import { TOWER_GUARDS } from '../story/collateral';
import { VALUES } from '../values';
import { ENCIRCLEMENT_CAN_MAKE, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 12, y: 28 };

/** Flares hurt El Mandato's units too, so all but the tanks have their posts in the shade (D-41.4). */
const TOWER_GARRISON: Garrison = {
  name: TOWER_GUARDS,
  middle: RIDGE,
  range: VALUES.collateral.guards,
  buildings: [
    ['broadcastTower', TOWER.x, TOWER.y],
    // Enough for the tower and the turrets, also during a flare. Without it they all go dark.
    ['fuelPlant', 69, 28],
    // At the way from the south.
    ['gunTurret', 60, 33],
    ['gunTurret', 67, 33],
    ['wall', 61, 35],
    ['wall', 62, 35],
    ['wall', 66, 35],
    // At the way from the east.
    ['gunTurret', 73, 22],
    ['wall', 76, 22],
    ['wall', 76, 26],
  ],
  guards: [
    ['rifleInfantry', 59, 32],
    ['rocketInfantry', 60, 32],
    ['rocketInfantry', 61, 32],
    ['rifleInfantry', 68, 22],
    ['rifleInfantry', 70, 22],
    ['mainTank', 64, 31],
    ['mainTank', 72, 25],
  ],
};

const held = heldBy([TOWER_GARRISON], START);

/**
 * Collateral, mission 5 of the Hartmann-Valois campaign (REQ-ENC-004). To play it outside the
 * campaign, start it with `?scenario=collateral`. It has no harder version yet (AC-ENC-001.7).
 */
export const COLLATERAL: Scenario = {
  name: 'collateral',
  map: COLLATERAL_MAP,
  story: 'collateral',
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
    { type: 'mainTank', faction: 'blue', dx: 2, dy: -2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 2 },
    { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: -2 },
    ...held.units,
  ],
  buildings: held.buildings,
  guardGroups: held.guardGroups,
  flares: 'announced',
  flaresHurtUnits: true,
  canMake: ENCIRCLEMENT_CAN_MAKE,
  spares: ['broadcastTower'],
};
