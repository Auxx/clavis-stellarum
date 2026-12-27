import { BONUSES } from '../bonuses';
import { bringFlareForward } from '../economy/flares';
import type { Faction } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { BuildingType, UnitType } from '../values';
import type { Scenario, ScenarioBuilding } from './scenario';

const START = { x: 6, y: 18 };
/** Where the field is. */
const FIELD = { left: 10, right: 12, y: 18 };

/** Narrow enough that a phone shows the whole width at the zoom a mission starts with. */
const MAP: MapDefinition = {
  name: 'Bonuses',
  rows: Array.from({ length: 24 }, (_, y) =>
    Array.from({ length: 14 }, (_, x) => {
      if (x === 0 || y === 0 || x === 13 || y === 23) return '#';
      if (x === START.x && y === START.y) return 'B';
      return y === FIELD.y && x >= FIELD.left && x <= FIELD.right ? 's' : '.';
    }).join(''),
  ),
};

/** Seconds until the flare, which leaves a few before it is announced. */
const FLARE_AT = 25;

/** Each building by its top-left tile. Red's wall is far enough from blue that nobody fires. */
const BUILDINGS: [BuildingType, Faction, number, number, built?: number][] = [
  ['wall', 'red', 3, 2],
  ['wall', 'red', 4, 2],
  ['wall', 'red', 5, 2],
  ['wall', 'blue', 3, 12],
  ['wall', 'blue', 4, 12],
  ['wall', 'blue', 5, 12],
  ['gunTurret', 'blue', 9, 12],
  ['campCentre', 'blue', 1, 15],
  // Rising, to see how fast it does.
  ['vehicleFactory', 'blue', 9, 14, 0.1],
  ['barracks', 'blue', 4, 15],
  ['capacitorBank', 'blue', 1, 18],
  ['fuelPlant', 'blue', 1, 20],
  ['fuelPlant', 'blue', 10, 20],
  ['waterPump', 'blue', 4, 20],
  ['substrateRefinery', 'blue', 7, 20],
];

const UNITS: [UnitType, Faction, number, number][] = [
  ['rifleInfantry', 'red', 7, 2],
  ['rifleInfantry', 'red', 8, 2],
  ['rocketInfantry', 'red', 9, 2],
  ['rifleInfantry', 'blue', 4, 14],
  ['rifleInfantry', 'blue', 5, 14],
  ['rocketInfantry', 'blue', 6, 14],
  ['mainTank', 'blue', 7, 14],
  ['harvester', 'blue', 8, 18],
];

/** Where a tile is from `B`. */
const from = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/**
 * A development scenario with all research and boosts (REQ-HUB-006, REQ-HUB-008): a camp
 * with a wall, a building that rises, a pump, two plants, a gun turret and a harvester at
 * work, a barracks that trains, a full capacitor bank to overcharge, and some infantry and a
 * tank. Red's infantry and wall, far off, have none, to compare with. A flare soon hurts the
 * infantry of both. Start it from the list of `?test`.
 * It isn't part of a player's path.
 */
export const BONUSES_SCENARIO: Scenario = {
  name: 'bonuses',
  map: MAP,
  uncovered: true,
  flaresHurtUnits: true,
  bonuses: BONUSES,
  script: (state) => {
    if (state.tick === 0) bringFlareForward(state, FLARE_AT);
    return [];
  },
  buildings: BUILDINGS.map(([type, faction, x, y, built]): ScenarioBuilding => ({
    type,
    faction,
    ...from(x, y),
    ...(built === undefined ? {} : { built }),
    ...(type === 'barracks' ? { queue: ['rifleInfantry'] } : {}),
    ...(type === 'capacitorBank' ? { charge: 1 } : {}),
  })),
  units: UNITS.map(([type, faction, x, y]) => ({ type, faction, ...from(x, y) })),
};
