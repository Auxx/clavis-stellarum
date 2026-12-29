import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';

const WIDTH = 52;
const HEIGHT = 28;
const START = { x: 6, y: 14 };
/** The top-left tile of Shinsei's camp centre. */
const CAMP = { x: 42, y: 13 };

/** The fields, by their top-left tile. Each is 6 × 4 tiles, and the refinery stands to the right of it. */
const FIELDS = [
  { x: 15, y: 20 },
  { x: 24, y: 4 },
] as const;
const FIELD = { width: 6, height: 4 };

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

const isField = (x: number, y: number) =>
  FIELDS.some(
    (field) =>
      x >= field.x && x < field.x + FIELD.width && y >= field.y && y < field.y + FIELD.height,
  );

/** By the top-left tile of each building. */
const SHINSEI: readonly [BuildingType, number, number][] = [
  ...FIELDS.map(({ x, y }): [BuildingType, number, number] => ['substrateRefinery', x + 8, y + 1]),
  ['campCentre', CAMP.x, CAMP.y],
  ['vehicleFactory', CAMP.x - 5, CAMP.y + 5],
  ['fuelPlant', CAMP.x + 5, CAMP.y - 4],
  ['fuelPlant', CAMP.x + 5, CAMP.y],
];

const BLUE: readonly [UnitType, number, number][] = [
  ['mainTank', 6, 12],
  ['mainTank', 8, 12],
  ['mainTank', 6, 16],
  ['mainTank', 8, 16],
  ['rocketInfantry', 9, 14],
  ['scoutVehicle', 11, 14],
  ['repairBot', 4, 13],
  ['repairBot', 4, 15],
];

/**
 * A development scenario to try an opponent that harvests (AC-WAR-008.3 to 008.5): two fields of
 * Shinsei's, each with a refinery, two harvesters and guards, and a camp with the vehicle factory that
 * replaces what is lost. The harvesters flee to the camp when both refineries are gone. Start it from the
 * list of `?test`. It isn't part of a player's path.
 */
export const OPPONENT_HARVESTS: Scenario = {
  name: 'opponentHarvests',
  map: {
    name: 'Opponent harvests',
    jungle: true,
    rows: Array.from({ length: HEIGHT }, (_, y) =>
      Array.from({ length: WIDTH }, (_, x) => {
        if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return 't';
        if (x === START.x && y === START.y) return 'B';
        if (x === CAMP.x && y === CAMP.y) return 'R';
        return isField(x, y) ? 's' : '.';
      }).join(''),
    ),
  },
  uncovered: true,
  // In front of the camp centre, between the buildings of the camp.
  opponentHarvests: { faction: 'green', refuge: { dx: -3, dy: 1, from: 'red' } },
  guardGroups: FIELDS.map(({ x, y }, i) => ({
    name: `field${i + 1}`,
    faction: 'green',
    ...place(x + 7, y + 2),
    ...VALUES.guards,
  })),
  units: [
    ...BLUE.map(([type, x, y]): ScenarioUnit => ({ type, faction: 'blue', ...place(x, y) })),
    ...FIELDS.flatMap(({ x, y }, i): ScenarioUnit[] => [
      { type: 'harvester', faction: 'green', ...place(x + 7, y) },
      { type: 'harvester', faction: 'green', ...place(x + 7, y + 3) },
      {
        type: 'augmentedTrooper',
        faction: 'green',
        guard: `field${i + 1}`,
        ...place(x + 7, y - 2),
      },
    ]),
  ],
  buildings: SHINSEI.map(([type, x, y]): ScenarioBuilding => ({
    type,
    faction: 'green',
    ...place(x, y),
  })),
};
