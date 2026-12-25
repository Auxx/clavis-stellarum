import { DARK_EDGE_MAP, HELD_ICE, OUTPOST } from '../map/dark-edge-map';
import { ICE_GUARDS, OUTPOST_GUARDS } from '../story/dark-edge';
import { VALUES } from '../values';
import { ENCIRCLEMENT_CAN_MAKE, type Garrison, heldBy } from './encirclement';
import type { Scenario, ScenarioUnit } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 8, y: 26 };

const OUTPOST_GARRISON: Garrison = {
  name: OUTPOST_GUARDS,
  middle: OUTPOST,
  range: VALUES.darkEdge.outpost,
  buildings: [
    ['campCentre', 86, 24],
    ['barracks', 84, 19],
    ['fuelPlant', 91, 20],
    ['fuelPlant', 91, 28],
    ['gunTurret', 78, 22],
    ['gunTurret', 78, 28],
    // On both sides of the road.
    ['wall', 76, 21],
    ['wall', 76, 22],
    ['wall', 76, 23],
    ['wall', 76, 27],
    ['wall', 76, 28],
    ['wall', 76, 29],
  ],
  guards: [
    ['rifleInfantry', 80, 23],
    ['rifleInfantry', 80, 27],
    ['rifleInfantry', 83, 17],
    ['rifleInfantry', 83, 28],
    ['rocketInfantry', 81, 23],
    ['rocketInfantry', 81, 25],
    ['rocketInfantry', 81, 27],
    ['mainTank', 79, 25],
    ['mainTank', 83, 23],
    ['mainTank', 82, 27],
  ],
};

/** The harder one has a factory, or the scout vehicle of its raids would never come (AC-ENC-003.7). */
const HARDER_OUTPOST: Garrison = {
  ...OUTPOST_GARRISON,
  buildings: [...OUTPOST_GARRISON.buildings, ['vehicleFactory', 84, 29]],
};

/** What El Mandato have on the ice in the harder version, in place of the slabs. */
const ICE_GARRISON: Garrison = {
  name: ICE_GUARDS,
  middle: HELD_ICE,
  range: VALUES.darkEdge.heldIce,
  buildings: [
    ['waterPump', 58, 25],
    ['gunTurret', 56, 22],
    ['gunTurret', 56, 30],
  ],
  guards: [
    ['rifleInfantry', 55, 25],
    ['rifleInfantry', 55, 28],
    ['rocketInfantry', 56, 24],
    ['rocketInfantry', 56, 28],
    ['mainTank', 57, 27],
  ],
};

const SLABS: readonly ScenarioUnit[] = [
  { type: 'slab', faction: 'wildlife', dx: 46, dy: -2, angle: Math.PI },
  { type: 'slab', faction: 'wildlife', dx: 49, dy: 2, angle: Math.PI },
];

/** The mission with these animals, and with El Mandato in these places. */
function darkEdge(
  animals: readonly ScenarioUnit[],
  garrisons: readonly Garrison[],
): Omit<Scenario, 'name'> {
  const held = heldBy(garrisons, START);
  return {
    map: DARK_EDGE_MAP,
    story: 'darkEdge',
    units: [
      { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
      { type: 'repairBot', faction: 'blue', dx: -2, dy: 0 },
      { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: -2 },
      { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
      { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: 2 },
      ...animals,
      ...held.units,
    ],
    buildings: held.buildings,
    guardGroups: held.guardGroups,
    // They only cut fuel, this far from the hot side (AC-ENC-003.2).
    flares: 'announced',
    canMake: ENCIRCLEMENT_CAN_MAKE,
  };
}

/**
 * The dark edge, a mission of the Hartmann-Valois campaign (REQ-ENC-003). To play it outside the
 * campaign, start it with `?scenario=darkEdge`.
 */
export const DARK_EDGE: Scenario = { name: 'darkEdge', ...darkEdge(SLABS, [OUTPOST_GARRISON]) };

/** The same for when it comes back as mission 5 (AC-ENC-003.7), with `?scenario=darkEdgeHarder`. */
export const DARK_EDGE_HARDER: Scenario = {
  name: 'darkEdgeHarder',
  harder: true,
  ...darkEdge([], [HARDER_OUTPOST, ICE_GARRISON]),
};
