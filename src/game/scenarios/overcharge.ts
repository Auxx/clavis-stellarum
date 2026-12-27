import { bringFlareForward } from '../economy/flares';
import type { BuildingType } from '../values';
import type { Scenario, ScenarioBuilding } from './scenario';

const WIDTH = 26;
const HEIGHT = 24;
const START = { x: 13, y: 12 };

/** Blue's camp, by the top-left tile of each building. */
const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', 5, 10],
  ['fuelPlant', 5, 5],
  ['fuelPlant', 8, 5],
  ['fuelPlant', 5, 15],
  ['radar', 8, 15],
  ['waterPump', 11, 5],
  ['barracks', 11, 15],
  ['vehicleFactory', 14, 14],
  ['gunTurret', 18, 9],
  ['gunTurret', 18, 12],
];

/** The banks, by the top-left tile and how full each is. */
const BANKS: readonly [number, number, number][] = [
  [10, 9, 0],
  [13, 9, 0.5],
  [10, 12, 1],
  [16, 6, 1],
];

/** Seconds until the flare, which leaves 5 before it is announced. */
const FLARE_AT = 25;

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/**
 * A development scenario to try overcharging (REQ-BLD-008): a camp with an empty, a half full and two
 * full capacitor banks, a barracks and a vehicle factory at work, and targets for the gun turrets. A
 * flare comes soon enough to turn an overcharge into a blackout. Start it from the list of `?test`. It
 * isn't part of a player's path.
 */
export const OVERCHARGE: Scenario = {
  name: 'overcharge',
  map: {
    name: 'Overcharge',
    rows: Array.from({ length: HEIGHT }, (_, y) =>
      Array.from({ length: WIDTH }, (_, x) => {
        if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
        if (x === START.x && y === START.y) return 'B';
        if (x === WIDTH - 2 && y === START.y) return 'R';
        return x >= 11 && x < 13 && y >= 5 && y < 7 ? 'i' : '.';
      }).join(''),
    ),
  },
  uncovered: true,
  script: (state) => {
    if (state.tick === 0) bringFlareForward(state, FLARE_AT);
    return [];
  },
  units: [
    // Harvesters, because they take long to destroy and don't fire back.
    { type: 'harvester', faction: 'red', ...place(22, 9) },
    { type: 'harvester', faction: 'red', ...place(22, 13) },
    { type: 'harvester', faction: 'red', ...place(23, 11) },
    { type: 'harvester', faction: 'red', ...place(22, 15) },
  ],
  buildings: [
    ...CAMP.map(([type, x, y]): ScenarioBuilding => {
      const building = { type, faction: 'blue', ...place(x, y) } as const;
      if (type === 'barracks') {
        return { ...building, queue: ['rifleInfantry', 'rocketInfantry', 'rifleInfantry'] };
      }
      return type === 'vehicleFactory'
        ? { ...building, queue: ['mainTank', 'mainTank', 'mainTank'] }
        : building;
    }),
    ...BANKS.map(([x, y, charge]): ScenarioBuilding => ({
      type: 'capacitorBank',
      faction: 'blue',
      ...place(x, y),
      charge,
    })),
  ],
};
