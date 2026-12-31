import { isTimeToTell, tellOfFlare } from '../economy/flare-warnings';
import { planFlare } from '../economy/flares';
import type { MapDefinition } from '../map/load-map';
import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

const WIDTH = 40;
const HEIGHT = 24;
const START = { x: 12, y: 12 };
/** From the end of a great flare to the announcement of the next one, in seconds. */
const PAUSE = 30;
/** The top-left tile of the rock overhang, in blue's camp. */
const OVERHANG = { x: 9, y: 8 };
/** The overhang throws its shade to the lower right, as `map-data.ts` shapes it. */
const OVERHANG_ROWS = ['####.', '####h', '.hhhh'];

const MAP: MapDefinition = {
  name: 'Great flare',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      if (x === WIDTH - 2 && y === START.y) return 'R';
      // For the water pump.
      if (x >= 10 && x < 12 && y >= 4 && y < 6) return 'i';
      const shape = OVERHANG_ROWS[y - OVERHANG.y]?.[x - OVERHANG.x];
      return shape ?? '.';
    }).join(''),
  ),
  objects: [{ kind: 'overhang', ...OVERHANG }],
};

/** Blue's camp, by the top-left tile of each building. */
const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', 3, 10],
  ['fuelPlant', 3, 4],
  ['fuelPlant', 6, 4],
  ['fuelPlant', 3, 17],
  ['fuelPlant', 6, 17],
  ['substrateRefinery', 3, 7],
  ['waterPump', 10, 4],
  ['barracks', 7, 14],
  ['vehicleFactory', 10, 15],
  ['radar', 7, 8],
  ['gunTurret', 16, 9],
  ['gunTurret', 16, 15],
];

/** Shinsei's camp, too far from blue's for anybody to fire. */
const GARDEN: readonly [BuildingType, number, number][] = [
  ['campCentre', 34, 10],
  ['fuelPlant', 33, 5],
  ['fuelPlant', 36, 5],
  ['geneClinic', 33, 16],
  ['gunTurret', 29, 9],
  ['gunTurret', 29, 15],
];

/** Blue's units, light and heavy, by tile. */
const OWN: readonly [UnitType, number, number][] = [
  ['rifleInfantry', 13, 11],
  ['rocketInfantry', 13, 13],
  ['scoutVehicle', 14, 11],
  ['mainTank', 14, 13],
  ['shieldCarrier', 13, 12],
  // In the shade.
  ['rifleInfantry', 11, 10],
];

/** Shinsei's guards, by tile. */
const GUARDS: readonly [UnitType, number, number][] = [
  ['augmentedTrooper', 31, 11],
  ['augmentedTrooper', 31, 13],
  ['tamedBeast', 32, 12],
];
/** The middle of what they guard. */
const GUARDED = { x: 31, y: 12 };

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/**
 * A development scenario to try great flares (REQ-ECO-007): blue's camp with a full capacitor bank,
 * a deployed mech, a shield carrier and a rock overhang, and a camp of Shinsei's with gun turrets
 * and a gene clinic. A great flare is announced at once, and the next one 30 seconds after each. Start it from
 * the list of `?test`. It isn't part of a player's path.
 */
export const GREAT_FLARE: Scenario = {
  name: 'greatFlare',
  map: MAP,
  uncovered: true,
  flares: 'announced',
  flaresHurtUnits: true,
  script: (state) => {
    if (state.flare === null) {
      const { warning } = VALUES.greatFlares;
      planFlare(state, 'great', state.flaresBegun === 0 ? warning : warning + PAUSE);
    }
    if (isTimeToTell(state)) tellOfFlare(state);
    return [];
  },
  guardGroups: [
    {
      name: 'garden',
      faction: 'green',
      ...place(GUARDED.x, GUARDED.y),
      alertRange: 6,
      chaseLimit: 10,
    },
  ],
  units: [
    ...OWN.map(([type, x, y]): ScenarioUnit => ({ type, faction: 'blue', ...place(x, y) })),
    { type: 'mech', faction: 'blue', ...place(15, 12), deployed: true },
    ...GUARDS.map(([type, x, y]): ScenarioUnit => ({
      type,
      faction: 'green',
      ...place(x, y),
      guard: 'garden',
    })),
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
    { type: 'capacitorBank', faction: 'blue', ...place(7, 11), charge: 1 },
    ...GARDEN.map(([type, x, y]): ScenarioBuilding => ({ type, faction: 'green', ...place(x, y) })),
  ],
};
