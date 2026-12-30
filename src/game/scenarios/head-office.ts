import type { MapDefinition } from '../map/load-map';
import { sendRaidFromOutpost } from '../enemy/raids';
import { cityGoals, lostBeforeFall } from '../story/city-falls';
import { SCRIPTS } from '../story/script';
import { after } from '../story/triggers';
import type { RaidForce, UnitType } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

const WIDTH = 32;
const HEIGHT = 24;
const START = { x: 6, y: 12 };

const MAP: MapDefinition = {
  name: 'Head office',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      // Only there because every map has a place for red.
      if (x === 2 && y === HEIGHT - 3) return 'R';
      return '.';
    }).join(''),
  ),
};

/** The player's units, in tiles from `B`. */
const OWN: readonly [UnitType, number, number][] = [
  ['mainTank', 5, -2],
  ['mainTank', 5, 0],
  ['mainTank', 5, 2],
  ['rocketInfantry', 3, -1],
  ['rocketInfantry', 3, 1],
  ['artillery', 2, 3],
  ['repairBot', 2, -3],
];

/** Shinsei's guards round the head office, in tiles from `B`. */
const GUARDS: readonly [UnitType, number, number][] = [
  ['augmentedTrooper', 16, -4],
  ['tamedBeast', 17, 4],
  ['augmentedTrooper', 23, 0],
];

const shinsei = (type: UnitType, dx: number, dy: number): ScenarioUnit => ({
  type,
  faction: 'green',
  dx,
  dy,
  guard: 'office',
});

const office = (type: ScenarioBuilding['type'], dx: number, dy: number): ScenarioBuilding => ({
  type,
  faction: 'green',
  dx,
  dy,
});

/** What sets out for the player's camp, a few seconds after the start. */
const RAID: RaidForce = { rifleInfantry: 4, rocketInfantry: 0, mainTank: 0 };
const RAID_AFTER = 5;

SCRIPTS['headOffice'] = {
  goals: cityGoals('green'),
  lost: lostBeforeFall('green'),
  triggers: [
    {
      name: 'raid',
      when: after(RAID_AFTER),
      then: (state) =>
        sendRaidFromOutpost(state, {
          number: 1,
          outpost: 'office',
          units: RAID,
          at: { x: state.map.blueStart.x, y: state.map.blueStart.y },
          targets: [{ building: 'any' }],
        }),
    },
  ],
};

/**
 * A development scenario to try how a city falls (REQ-BLD-011, REQ-WAR-011): a damaged head office of
 * Shinsei's with what stands round it, and a raid of theirs that is on its way. Destroy the office, and
 * search its ruins. Start it from the list of `?test`. It isn't part of a player's path.
 */
export const HEAD_OFFICE: Scenario = {
  name: 'headOffice',
  map: MAP,
  uncovered: true,
  flares: 'announced',
  story: 'headOffice',
  goalTexts: {
    headOfficeDestroyed: 'Destroy the head office',
    ruinsSearched: 'Search the ruins of the head office',
  },
  guardGroups: [{ name: 'office', faction: 'green', dx: 19, dy: 0, alertRange: 6, chaseLimit: 10 }],
  units: [
    ...OWN.map(([type, dx, dy]): ScenarioUnit => ({ type, faction: 'blue', dx, dy })),
    ...GUARDS.map(([type, dx, dy]) => shinsei(type, dx, dy)),
    { ...shinsei('mech', 18, 6), deployed: true },
  ],
  buildings: [
    { type: 'campCentre', faction: 'blue', dx: -4, dy: -1 },
    { type: 'fuelPlant', faction: 'blue', dx: -4, dy: 3 },
    { ...office('headOffice', 18, -2), health: 0.35 },
    office('fuelPlant', 22, -8),
    office('barracks', 22, 5),
    office('gunTurret', 17, -6),
    office('gunTurret', 23, -5),
  ],
};
