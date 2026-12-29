import { DEPOSITS, HOSTILE_TAKEOVER_MAP, SHINSEI_CAMP } from '../map/hostile-takeover-map';
import { guardsOfPump } from '../story/hostile-takeover';
import { CAMP_GUARDS } from '../story/shinsei-camp';
import { VALUES } from '../values';
import { type Garrison, heldBy, canMakeInWar } from './encirclement';
import type { Scenario } from './scenario';

/** Blue's start, `B` on the map. */
const START = { x: 9, y: 30 };

const { start, raid, takeBack, waveTimes, wave, pumpGuards, campGuards } = VALUES.hostileTakeover;

/** What stands at each pump beside it, from the weakest to the strongest (AC-WAR-002.3). */
const AT_PUMPS: Readonly<
  Record<(typeof DEPOSITS)[number]['name'], Pick<Garrison, 'buildings' | 'guards'>>
> = {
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

const held = heldBy(
  [
    ...DEPOSITS.map(({ name, pump }): Garrison => ({
      name: guardsOfPump({ name }),
      middle: pump,
      range: pumpGuards,
      buildings: [['waterPump', pump.x, pump.y], ...AT_PUMPS[name].buildings],
      guards: AT_PUMPS[name].guards,
    })),
    CAMP,
  ],
  START,
  'green',
);

/**
 * Hostile takeover, a mission 6 of the Hartmann-Valois campaign (REQ-WAR-002). To play it outside the
 * campaign, start it from the list of `?test`. It has no harder version yet (AC-WAR-001.5).
 */
export const HOSTILE_TAKEOVER: Scenario = {
  name: 'hostileTakeover',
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
  sends: { raid, takeBack, waves: waveTimes.map(() => wave) },
};
