import { ASSET_RECOVERY_MAP, SETTLEMENTS, SHINSEI_CAMP } from '../map/asset-recovery-map';
import { guardsOfSettlement } from '../story/asset-recovery';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { VALUES } from '../values';
import { canMakeInWar, type Garrison, heldBy } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 42 };

const {
  start,
  raid,
  harderRaid,
  forGroup,
  harderForGroup,
  lastAttack,
  harderLastAttack,
  settlementGuards,
  campGuards,
} = VALUES.assetRecovery;

/** What stands round each settlement, by its name. */
type AtSettlements = Readonly<
  Record<(typeof SETTLEMENTS)[number]['name'], Pick<Garrison, 'buildings' | 'guards'>>
>;

/** From the weakest to the strongest (AC-WAR-006.5). */
const AT_SETTLEMENTS: AtSettlements = {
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

/** The same in the harder version, with a turret at each settlement (AC-WAR-006.9). */
const HARDER_AT_SETTLEMENTS: AtSettlements = {
  west: {
    buildings: [['gunTurret', 38, 14]],
    guards: [...AT_SETTLEMENTS.west.guards, ['rocketInfantry', 43, 15]],
  },
  south: {
    buildings: [['gunTurret', 52, 70]],
    guards: [...AT_SETTLEMENTS.south.guards, ['augmentedTrooper', 58, 74], ['tamedBeast', 53, 73]],
  },
  east: {
    // The second turret is at the way from the camp.
    buildings: [...AT_SETTLEMENTS.east.buildings, ['gunTurret', 98, 13]],
    guards: [
      ...AT_SETTLEMENTS.east.guards,
      ['augmentedTrooper', 94, 16],
      ['rocketInfantry', 88, 16],
      ['mainTank', 97, 17],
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

/** The same in the harder version, whose fuel lasts through a flare, but not with a plant lost. */
const HARDER_CAMP: Garrison = {
  ...CAMP,
  buildings: [
    ...CAMP.buildings,
    // At the way from the east settlement.
    ['gunTurret', 110, 31],
  ],
  guards: [...CAMP.guards, ['mainTank', 112, 32]],
};

/** The mission with Shinsei in these places. */
function assetRecovery(atSettlements: AtSettlements, camp: Garrison): Omit<Scenario, 'name'> {
  const held = heldBy(
    [
      ...SETTLEMENTS.map(({ name, houses }): Garrison => ({
        name: guardsOfSettlement({ name }),
        middle: { x: houses.x + 2, y: houses.y + 2 },
        range: settlementGuards,
        ...atSettlements[name],
      })),
      camp,
    ],
    START,
    'green',
  );
  return {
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
  };
}

/**
 * Asset recovery, a mission 7 or 8 of the Hartmann-Valois campaign (REQ-WAR-006). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const ASSET_RECOVERY: Scenario = {
  name: 'assetRecovery',
  ...assetRecovery(AT_SETTLEMENTS, CAMP),
  sends: { raid, forGroup, waves: [lastAttack] },
};

/** The same for when it comes back as mission 8, with workers who don't want to leave (AC-WAR-006.9). */
export const ASSET_RECOVERY_HARDER: Scenario = {
  name: 'assetRecoveryHarder',
  harder: true,
  workersGoBack: true,
  ...assetRecovery(HARDER_AT_SETTLEMENTS, HARDER_CAMP),
  sends: { raid: harderRaid, forGroup: harderForGroup, waves: [harderLastAttack] },
};
