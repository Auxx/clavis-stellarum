import { DEPOSITS, HOSTILE_TAKEOVER_MAP, SHINSEI_CAMP } from '../map/hostile-takeover-map';
import { guardsOfPump } from '../story/hostile-takeover';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { VALUES } from '../values';
import { type Garrison, heldBy, canMakeInWar } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 30 };

const {
  start,
  raid,
  harderRaid,
  takeBack,
  harderTakeBack,
  waveTimes,
  wave,
  harderWave,
  pumpGuards,
  campGuards,
} = VALUES.hostileTakeover;

/** What stands at each pump beside it, by the name of its deposit. */
type AtPumps = Readonly<
  Record<(typeof DEPOSITS)[number]['name'], Pick<Garrison, 'buildings' | 'guards' | 'mutations'>>
>;

/** From the weakest to the strongest (AC-WAR-002.3). */
const AT_PUMPS: AtPumps = {
  west: {
    buildings: [],
    guards: [
      ['augmentedTrooper', 35, 14],
      ['augmentedTrooper', 38, 18],
    ],
  },
  middle: {
    buildings: [['gunTurret', 48, 43]],
    guards: [
      ['augmentedTrooper', 46, 47],
      ['augmentedTrooper', 53, 43],
      ['rocketInfantry', 50, 43],
      ['tamedBeast', 46, 45],
      ['tamedBeast', 56, 47],
    ],
  },
  east: {
    buildings: [['gunTurret', 68, 16]],
    guards: [
      ['augmentedTrooper', 67, 13],
      ['augmentedTrooper', 69, 18],
      ['augmentedTrooper', 72, 18],
      ['rocketInfantry', 68, 11],
      ['tamedBeast', 67, 9],
      ['tamedBeast', 75, 18],
      ['mainTank', 70, 9],
    ],
  },
};

/** What the clinic beside a pump has made of its guards by the start (AC-WAR-009.2). */
const MUTATED: Garrison['mutations'] = {
  augmentedTrooper: 'thickSkin',
  rocketInfantry: 'strongMuscles',
  tamedBeast: 'quickLegs',
};

/** The same in the harder version, with a gene clinic at the middle and the east pump (AC-WAR-009.1). */
const HARDER_AT_PUMPS: AtPumps = {
  west: {
    buildings: [],
    guards: [...AT_PUMPS.west.guards, ['augmentedTrooper', 41, 18], ['tamedBeast', 36, 17]],
  },
  middle: {
    buildings: [...AT_PUMPS.middle.buildings, ['geneClinic', 57, 44]],
    guards: [...AT_PUMPS.middle.guards, ['augmentedTrooper', 47, 48], ['tamedBeast', 55, 43]],
    mutations: MUTATED,
  },
  east: {
    // The second turret is at the way from the west, and the clinic behind the pump in reach of most guards.
    buildings: [...AT_PUMPS.east.buildings, ['gunTurret', 66, 10], ['geneClinic', 72, 8]],
    guards: [...AT_PUMPS.east.guards, ['rocketInfantry', 66, 13], ['tamedBeast', 70, 17]],
    mutations: MUTATED,
  },
};

/** Shinsei's camp, with the ways past it left free for the counter-attack from the edge. */
const CAMP: Garrison = {
  name: CAMP_GUARDS,
  middle: SHINSEI_CAMP,
  range: campGuards,
  buildings: [
    ['campCentre', 89, 24],
    ['fuelPlant', 93, 23],
    ['fuelPlant', 94, 26],
    ['fuelPlant', 92, 37],
    ['barracks', 85, 26],
    ['geneClinic', 86, 34],
    ['vehicleFactory', 88, 37],
    ['gunTurret', 80, 28],
    ['gunTurret', 80, 33],
  ],
  guards: [
    ['augmentedTrooper', 82, 27],
    ['augmentedTrooper', 82, 32],
    ['augmentedTrooper', 84, 37],
    ['rocketInfantry', 83, 29],
    ['rocketInfantry', 83, 33],
    ['tamedBeast', 81, 30],
    ['tamedBeast', 81, 31],
    ['mainTank', 84, 31],
    ['mainTank', 86, 29],
  ],
};

/** The same in the harder version, with the fuel for all three clinics, but not once a plant is lost in a flare. */
const HARDER_CAMP: Garrison = {
  ...CAMP,
  buildings: [
    ...CAMP.buildings,
    ['fuelPlant', 95, 37],
    // At the way from the east pump.
    ['gunTurret', 83, 23],
  ],
  guards: [...CAMP.guards, ['mainTank', 85, 23]],
};

/** The mission with Shinsei in these places. */
function hostileTakeover(atPumps: AtPumps, camp: Garrison): Omit<Scenario, 'name'> {
  const held = heldBy(
    [
      ...DEPOSITS.map(({ name, pump }): Garrison => ({
        ...atPumps[name],
        name: guardsOfPump({ name }),
        middle: pump,
        range: pumpGuards,
        buildings: [['waterPump', pump.x, pump.y], ...atPumps[name].buildings],
      })),
      camp,
    ],
    START,
    'green',
  );
  return {
    map: HOSTILE_TAKEOVER_MAP,
    story: 'hostileTakeover',
    resources: start,
    units: [
      { type: 'mobileCamp', faction: 'blue', dx: 0, dy: 0 },
      { type: 'scoutVehicle', faction: 'blue', dx: 3, dy: 0 },
      { type: 'mainTank', faction: 'blue', dx: 2, dy: -2 },
      { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 2 },
      { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 2 },
      { type: 'rocketInfantry', faction: 'blue', dx: 0, dy: -2 },
      { type: 'repairBot', faction: 'blue', dx: -2, dy: 0 },
      ...held.units,
    ],
    buildings: held.buildings,
    guardGroups: held.guardGroups,
    // They only cut fuel, this far from the hot side (AC-WAR-002.2).
    flares: 'announced',
    harvestingDrawsPacks: true,
    canMake: canMakeInWar,
    spares: ['waterPump'],
  };
}

/**
 * Hostile takeover, a mission 6 of the Hartmann-Valois campaign (REQ-WAR-002). To play it outside the
 * campaign, start it from the list of `?test`.
 */
export const HOSTILE_TAKEOVER: Scenario = {
  name: 'hostileTakeover',
  ...hostileTakeover(AT_PUMPS, CAMP),
  sends: { raid, takeBack, waves: waveTimes.map(() => wave) },
};

/** The same for when it comes back as mission 7 (REQ-WAR-009). */
export const HOSTILE_TAKEOVER_HARDER: Scenario = {
  name: 'hostileTakeoverHarder',
  harder: true,
  ...hostileTakeover(HARDER_AT_PUMPS, HARDER_CAMP),
  sends: { raid: harderRaid, takeBack: harderTakeBack, waves: waveTimes.map(() => harderWave) },
};
