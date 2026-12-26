import { EAST_SHELTER, HOT_EDGE_MAP, NORTH_SHELTER, OUTPOST } from '../map/hot-edge-map';
import { OUTPOST_GUARDS, SHELTER_GUARDS } from '../story/hot-edge';
import { VALUES } from '../values';
import { ENCIRCLEMENT_CAN_MAKE, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 22 };

/** Flares hurt El Mandato's units too, so all but tanks have their posts in the shade. */
const OUTPOST_GARRISON: Garrison = {
  name: OUTPOST_GUARDS,
  middle: OUTPOST,
  range: VALUES.hotEdge.outpost,
  buildings: [
    ['barracks', 62, 21],
    ['fuelPlant', 62, 26],
    // Enough for the turrets of the held shelters during a flare too.
    ['fuelPlant', 64, 26],
    ['gunTurret', 52, 24],
  ],
  guards: [
    ['rifleInfantry', 56, 25],
    ['rifleInfantry', 57, 25],
    ['rocketInfantry', 58, 25],
    ['scoutVehicle', 60, 25],
    ['mainTank', 53, 27],
  ],
};

/** The shelters that El Mandato hold in the harder version (AC-ENC-002.8). */
const HELD_SHELTERS: readonly Garrison[] = [
  {
    name: SHELTER_GUARDS[0],
    middle: NORTH_SHELTER,
    range: VALUES.hotEdge.heldShelter,
    buildings: [['gunTurret', 53, 9]],
    guards: [
      ['rifleInfantry', 49, 8],
      ['rifleInfantry', 50, 8],
      ['rocketInfantry', 51, 8],
    ],
  },
  {
    name: SHELTER_GUARDS[1],
    middle: EAST_SHELTER,
    range: VALUES.hotEdge.heldShelter,
    buildings: [['gunTurret', 73, 19]],
    guards: [
      ['rifleInfantry', 74, 17],
      ['rifleInfantry', 75, 17],
      ['rocketInfantry', 76, 17],
    ],
  },
];

/** The mission with El Mandato in these places. */
function hotEdge(garrisons: readonly Garrison[]): Omit<Scenario, 'name'> {
  const held = heldBy(garrisons, START);
  return {
    map: HOT_EDGE_MAP,
    story: 'hotEdge',
    units: [
      { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
      { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
      { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: -2 },
      { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
      { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: 2 },
      ...held.units,
    ],
    buildings: held.buildings,
    guardGroups: held.guardGroups,
    flares: 'announced',
    flaresHurtUnits: true,
    canMake: ENCIRCLEMENT_CAN_MAKE,
  };
}

/**
 * The hot edge, a mission of the Hartmann-Valois campaign (REQ-ENC-002). To play it outside the
 * campaign, start it with `?scenario=hotEdge`.
 */
export const HOT_EDGE: Scenario = { name: 'hotEdge', ...hotEdge([OUTPOST_GARRISON]) };

/** The same for when it comes back as mission 5 (AC-ENC-002.8), with `?scenario=hotEdgeHarder`. */
export const HOT_EDGE_HARDER: Scenario = {
  name: 'hotEdgeHarder',
  harder: true,
  ...hotEdge([OUTPOST_GARRISON, ...HELD_SHELTERS]),
};
