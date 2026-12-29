import { bringFlareForward } from '../economy/flares';
import type { BuildingType } from '../values';
import type { Scenario, ScenarioBuilding } from './scenario';

/**
 * The deposit. Each of its three parts holds one fuel rig wherever that stands, and no place reaches into two
 * parts, so three always fit and never four (AC-BLD-010.2, D-58.25).
 */
export const DEPOSIT_ROWS = [
  'fff...',
  'fff...',
  'ffffff',
  '...fff',
  '...fff',
  '.fff..',
  '.fff..',
  '.fff..',
] as const;

const WIDTH = 36;
const HEIGHT = 22;
/** In the bend of the deposit, so that a phone shows all of it at the start. */
const START = { x: 25, y: 12 };
/** The top-left tile of the deposit, beyond the area of the camp centre. */
export const DEPOSIT = { x: 21, y: 7 } as const;

const CAMP: readonly [BuildingType, number, number][] = [
  ['campCentre', 5, 9],
  ['fuelPlant', 5, 5],
  ['barracks', 9, 5],
  ['radar', 5, 14],
  ['capacitorBank', 9, 14],
];

/** Seconds until the flare, which leaves some to see the bank fill before it. */
const FLARE_AT = 60;

const place = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/**
 * A development scenario to try fuel rigs (REQ-BLD-010): a camp with an empty capacitor bank, and a full
 * deposit out of its area, with a finished fuel rig, one that is rising and room for a third. Start it from the
 * list of `?test`. It isn't part of a player's path.
 */
export const FUEL_RIG: Scenario = {
  name: 'fuelRig',
  map: {
    name: 'Fuel rig',
    rows: Array.from({ length: HEIGHT }, (_, y) =>
      Array.from({ length: WIDTH }, (_, x) => {
        if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
        if (x === START.x && y === START.y) return 'B';
        return DEPOSIT_ROWS[y - DEPOSIT.y]?.[x - DEPOSIT.x] ?? '.';
      }).join(''),
    ),
  },
  uncovered: true,
  resources: { substrate: 3000, water: 300 },
  script: (state) => {
    if (state.tick === 0) bringFlareForward(state, FLARE_AT);
    return [];
  },
  units: [
    { type: 'mobileCamp', faction: 'blue', ...place(15, 11) },
    { type: 'mech', faction: 'blue', ...place(15, 14) },
    { type: 'repairBot', faction: 'blue', ...place(19, 12) },
  ],
  buildings: [
    ...CAMP.map(([type, x, y]): ScenarioBuilding => ({ type, faction: 'blue', ...place(x, y) })),
    { type: 'fuelRig', faction: 'blue', ...place(DEPOSIT.x, DEPOSIT.y) },
    { type: 'fuelRig', faction: 'blue', ...place(DEPOSIT.x + 4, DEPOSIT.y + 2), built: 0.5 },
  ],
};
