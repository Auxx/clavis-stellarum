import { buildingHealthOf, fullHealthOf } from '../bonuses';
import type { MapDefinition } from '../map/load-map';
import type { MissionState } from '../mission';
import type { BuildingType, UnitType } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

/** Open ground, so that all of the ring shows. */
const MAP: MapDefinition = {
  name: 'Shields',
  rows: [
    '############################',
    ...Array<string>(11).fill('#..........................#'),
    '#............B...........R.#',
    ...Array<string>(11).fill('#..........................#'),
    '############################',
  ],
};

/** Those in the fight, in tiles from `B`. The carrier in their middle is the first unit there is. */
const FIGHTERS: readonly [UnitType, number, number][] = [
  ['shieldCarrier', 0, 0],
  ['mainTank', -1, -2],
  ['mainTank', 1, -2],
  ['rifleInfantry', -2, -1],
  ['rocketInfantry', 2, -1],
  ['arcBot', 0, 2],
];

/** Out of reach of everything: a carrier whose shield stays whole, with a tank to send under it. */
const RESERVE: readonly [UnitType, number, number][] = [
  ['shieldCarrier', 8, 8],
  ['mainTank', 6, 8],
];

/** The camp, with a full bank to start an overcharge, by the top-left tile of each building. */
const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', -10, 6],
  ['fuelPlant', -10, 3],
  ['fuelPlant', -6, 9],
  ['capacitorBank', -5, 6],
];

/** What fires at the fighters. */
const TURRETS: readonly [number, number][] = [
  [-2, -7],
  [2, -7],
];

/** Nobody gets below this share of their health, so that the fight goes on. */
const LEAST_HEALTH = 0.3;

/**
 * Keeps everybody standing. The shield is then used up, comes back and is used up again for as long as
 * somebody looks.
 */
function keepStanding(state: MissionState): void {
  for (const unit of state.units) {
    unit.health = Math.max(unit.health, LEAST_HEALTH * fullHealthOf(state, unit));
  }
  for (const building of state.buildings) {
    const { type, faction, health } = building;
    building.health = Math.max(health, LEAST_HEALTH * buildingHealthOf(state, type, faction));
  }
}

/**
 * A development scenario to look at shields (REQ-UNT-017): a shield carrier among units that two gun
 * turrets fire at without end, another one beside the fight, and a full capacitor bank. Start it from
 * the list of `?test`. It isn't part of a player's path.
 */
export const SHIELDS: Scenario = {
  name: 'shields',
  map: MAP,
  uncovered: true,
  script: (state) => {
    keepStanding(state);
    return [];
  },
  units: [...FIGHTERS, ...RESERVE].map(([type, dx, dy]): ScenarioUnit => ({
    type,
    faction: 'blue',
    dx,
    dy,
    angle: -Math.PI / 2,
  })),
  buildings: [
    ...CAMP.map(([type, dx, dy]): ScenarioBuilding => ({
      type,
      faction: 'blue',
      dx,
      dy,
      ...(type === 'capacitorBank' && { charge: 1 }),
    })),
    ...TURRETS.map(([dx, dy]): ScenarioBuilding => ({
      type: 'gunTurret',
      faction: 'red',
      dx,
      dy,
    })),
    { type: 'fuelPlant', faction: 'red', dx: 0, dy: -11 },
  ],
};
