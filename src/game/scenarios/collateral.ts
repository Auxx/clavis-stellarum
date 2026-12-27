import {
  COLLATERAL_MAP,
  NORTH_PATROL_WAY,
  RIDGE,
  SOUTH_PATROL_WAY,
  TOWER,
} from '../map/collateral-map';
import { PATROLS, TOWER_GUARDS } from '../story/collateral';
import { VALUES } from '../values';
import { ENCIRCLEMENT_CAN_MAKE, type Garrison, heldBy, WAR_CAN_MAKE } from './encirclement';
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

/** The same in the harder version, with more turrets and a deployed mech at each way in (AC-WAR-004.1). */
const STRONGER_TOWER_GARRISON: Garrison = {
  ...TOWER_GARRISON,
  buildings: [
    ...TOWER_GARRISON.buildings,
    // One isn't enough for five turrets and the tower during a flare.
    ['fuelPlant', 71, 28],
    ['gunTurret', 68, 31],
    ['gunTurret', 73, 26],
  ],
  deployedMechs: [
    [62, 34],
    [74, 23],
  ],
};

/** The patrols of the harder version, each at the first place of its way (AC-WAR-004.2). */
const PATROL_GROUPS: readonly Garrison[] = [SOUTH_PATROL_WAY, NORTH_PATROL_WAY].map(
  (way, index): Garrison => {
    const [start] = way;
    return {
      name: PATROLS[index] as string,
      middle: start,
      range: VALUES.collateral.patrol,
      buildings: [],
      guards: [
        ['scoutVehicle', start.x, start.y],
        ['rifleInfantry', start.x, start.y + 1],
        ['rocketInfantry', start.x + 1, start.y],
      ],
      way,
    };
  },
);

/** The mission with El Mandato in these places. */
function collateral(garrisons: readonly Garrison[]): Omit<Scenario, 'name'> {
  const held = heldBy(garrisons, START);
  return {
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
}

/**
 * Collateral, mission 5 of the Hartmann-Valois campaign (REQ-ENC-004). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const COLLATERAL: Scenario = { name: 'collateral', ...collateral([TOWER_GARRISON]) };

const { harderRaid, harderWave, waveTimes } = VALUES.collateral;

/** The same for when it comes back as mission 6 (REQ-WAR-004), with what is new to make then. */
export const COLLATERAL_HARDER: Scenario = {
  name: 'collateralHarder',
  harder: true,
  ...collateral([STRONGER_TOWER_GARRISON, ...PATROL_GROUPS]),
  canMake: WAR_CAN_MAKE,
  sends: { raid: harderRaid, waves: waveTimes.map(() => harderWave) },
};
