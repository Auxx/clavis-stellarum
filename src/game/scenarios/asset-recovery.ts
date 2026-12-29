import { ASSET_RECOVERY_MAP, SETTLEMENTS, SHINSEI_CAMP } from '../map/asset-recovery-map';
import { guardsOfSettlement } from '../story/asset-recovery';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { VALUES } from '../values';
import { canMakeInWar, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 42 };

const { start, raid, forGroup, lastAttack, settlementGuards, campGuards } = VALUES.assetRecovery;

/** What stands round each settlement, from the weakest to the strongest (AC-WAR-006.5). */
const AT_SETTLEMENTS: Readonly<
  Record<(typeof SETTLEMENTS)[number]['name'], Pick<Garrison, 'buildings' | 'guards'>>
> = {
  west: {
    buildings: [],
    guards: [
      ['augmentedTrooper', 39, 15],
      ['augmentedTrooper', 46, 14],
    ],
  },
  south: {
    buildings: [],
    guards: [
      ['augmentedTrooper', 53, 71],
      ['augmentedTrooper', 61, 71],
      ['rocketInfantry', 55, 73],
      ['tamedBeast', 62, 69],
    ],
  },
  east: {
    buildings: [['gunTurret', 85, 13]],
    guards: [
      ['augmentedTrooper', 87, 15],
      ['augmentedTrooper', 95, 13],
      ['augmentedTrooper', 90, 16],
      ['rocketInfantry', 93, 15],
      ['tamedBeast', 87, 12],
      ['tamedBeast', 96, 15],
      ['mainTank', 88, 13],
    ],
  },
};

/** Shinsei's camp, with the ways past it left free for the last attack from the edge. */
const CAMP: Garrison = {
  name: CAMP_GUARDS,
  middle: SHINSEI_CAMP,
  range: campGuards,
  buildings: [
    ['campCentre', 114, 34],
    ['fuelPlant', 118, 33],
    ['fuelPlant', 119, 36],
    ['fuelPlant', 117, 47],
    ['barracks', 110, 36],
    ['geneClinic', 111, 44],
    ['vehicleFactory', 113, 47],
    ['gunTurret', 105, 38],
    ['gunTurret', 105, 43],
  ],
  guards: [
    ['augmentedTrooper', 107, 37],
    ['augmentedTrooper', 107, 42],
    ['augmentedTrooper', 109, 47],
    ['rocketInfantry', 108, 39],
    ['rocketInfantry', 108, 43],
    ['tamedBeast', 106, 40],
    ['tamedBeast', 106, 41],
    ['mainTank', 109, 41],
    ['mainTank', 111, 39],
  ],
};

const held = heldBy(
  [
    ...SETTLEMENTS.map(({ name, houses }): Garrison => ({
      name: guardsOfSettlement({ name }),
      middle: { x: houses.x + 2, y: houses.y + 2 },
      range: settlementGuards,
      ...AT_SETTLEMENTS[name],
    })),
    CAMP,
  ],
  START,
  'green',
);

/**
 * Asset recovery, a mission 7 or 8 of the Hartmann-Valois campaign (REQ-WAR-006). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const ASSET_RECOVERY: Scenario = {
  name: 'assetRecovery',
  map: ASSET_RECOVERY_MAP,
  story: 'assetRecovery',
  resources: start,
  units: [
    { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
    { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: -2 },
    { type: 'mainTank', faction: 'blue', dx: 1, dy: -3 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
    { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 2 },
    { type: 'rocketInfantry', faction: 'blue', dx: -1, dy: -2 },
    { type: 'repairBot', faction: 'blue', dx: -2, dy: 0 },
    ...SETTLEMENTS.map(
      ({ home }) =>
        ({
          type: 'workers',
          faction: 'green',
          dx: home.x - START.x,
          dy: home.y - START.y,
        }) as const,
    ),
    ...held.units,
  ],
  buildings: held.buildings,
  guardGroups: held.guardGroups,
  // They only cut fuel, this far from the hot side (AC-WAR-006.2).
  flares: 'announced',
  harvestingDrawsPacks: true,
  canMake: canMakeInWar,
  sends: { raid, forGroup, waves: [lastAttack] },
};
