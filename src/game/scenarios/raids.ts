import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { sendRaidFromOutpost } from '../enemy/raids';
import type { MapDefinition } from '../map/load-map';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import type { BuildingType, RaidForce, UnitType } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** Blue's camp, from the top-left tile of each building, in tiles from `B`. */
const BLUE_BUILDINGS: [BuildingType, number, number][] = [
  ['campCentre', 7, 3],
  ['substrateRefinery', 5, 7],
  ['fuelPlant', 11, 4],
];

/**
 * A development scenario for trying raids: the test mission, but blue starts with a finished
 * camp in place of its mobile camp, so that raids have a target from the start. Start it with
 * `?scenario=raids&debug`, to send raids from the debug panel. It isn't part of a player's
 * path.
 */
export const RAIDS: Scenario = {
  name: 'raids',
  map: TEST_MISSION.map,
  units: TEST_MISSION.units.filter(({ type }) => type !== 'mobileCamp'),
  guardGroups: TEST_MISSION.guardGroups ?? [],
  buildings: [
    ...(TEST_MISSION.buildings ?? []),
    ...BLUE_BUILDINGS.map(([type, dx, dy]): ScenarioBuilding => ({
      type,
      faction: 'blue',
      dx,
      dy,
    })),
  ],
  // The test mission's, which this camp has from the start.
  raidTargets: [{ building: 'substrateRefinery' }],
};

const WIDTH = 44;
const HEIGHT = 36;
/** `B`, between blue's two camps. */
const START = { x: 8, y: 17 };
/** Rock between the two outposts, so that they read as separate places. */
const ROCKS: readonly TilePosition[] = [
  { x: 29, y: 17 },
  { x: 30, y: 17 },
  { x: 30, y: 18 },
  { x: 31, y: 18 },
  { x: 36, y: 16 },
  { x: 36, y: 17 },
  { x: 37, y: 17 },
  { x: 41, y: 18 },
  { x: 42, y: 18 },
];

const OUTPOSTS_MAP: MapDefinition = {
  name: 'Outposts',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (ROCKS.some((rock) => rock.x === x && rock.y === y)) return '#';
      if (x === START.x && y === START.y) return 'B';
      return '.';
    }).join(''),
  ),
};

/** Smaller than the practice battle's, so that the two outposts stay apart. In tiles. */
const OUTPOST_ALERT_RANGE = 6;
const OUTPOST_CHASE_LIMIT = 8;
/** When the first raids set out, and how long after that the next ones do. */
const FIRST_RAID_TICKS = secondsToTicks(30);
const RAID_INTERVAL_TICKS = secondsToTicks(90);

/** A tile of the map, as a scenario measures it from `B`. */
const fromStart = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

interface Outpost {
  name: string;
  /** The tile in the middle of its guard group. */
  middle: [number, number];
  /** The top-left tile of each building. */
  buildings: readonly [BuildingType, number, number][];
  guards: readonly [UnitType, number, number][];
  raid: RaidForce;
}

/** Red's outposts in the east. Only the southern one has a vehicle factory. */
const RED_OUTPOSTS: readonly Outpost[] = [
  {
    name: 'north',
    middle: [34, 8],
    buildings: [
      ['barracks', 36, 5],
      ['fuelPlant', 36, 10],
      ['gunTurret', 31, 8],
    ],
    guards: [
      ['rifleInfantry', 32, 6],
      ['rifleInfantry', 32, 10],
      ['rocketInfantry', 34, 6],
      ['mainTank', 33, 8],
    ],
    raid: { rifleInfantry: 2, rocketInfantry: 1, mainTank: 0 },
  },
  {
    name: 'south',
    middle: [34, 27],
    buildings: [
      ['barracks', 36, 24],
      ['fuelPlant', 36, 29],
      ['vehicleFactory', 38, 26],
      ['gunTurret', 31, 27],
    ],
    guards: [
      ['rifleInfantry', 32, 25],
      ['rifleInfantry', 32, 29],
      ['rocketInfantry', 34, 25],
      ['mainTank', 33, 27],
    ],
    raid: { rifleInfantry: 2, rocketInfantry: 0, mainTank: 1 },
  },
];

/** Blue's two camps, by the top-left tile of each building. */
const BLUE_CAMPS: readonly [BuildingType, number, number][] = [
  ['campCentre', 5, 5],
  ['fuelPlant', 9, 5],
  ['substrateRefinery', 5, 9],
  ['campCentre', 5, 27],
  ['fuelPlant', 9, 28],
];

/** Blue's force, between its camps and out of the outposts' reach. */
const BLUE_FORCE: readonly [UnitType, number, number][] = [
  ['mainTank', 13, 15],
  ['mainTank', 13, 17],
  ['mainTank', 13, 19],
  ['rocketInfantry', 11, 16],
  ['rocketInfantry', 11, 18],
  ['rifleInfantry', 11, 17],
  ['scoutVehicle', 15, 17],
];

/**
 * Sends a raid from each outpost at the same time, each for another of blue's camp centres that
 * still stand, or both for the only one. Works from the tick alone (D-10.6).
 */
function sendOutpostRaids(state: MissionState): Command[] {
  const since = state.tick - FIRST_RAID_TICKS;
  if (since < 0 || since % RAID_INTERVAL_TICKS !== 0) return [];
  const centres = buildingsOf(state, 'blue', 'campCentre').filter(({ health }) => health > 0);
  if (centres.length === 0) return [];
  const wave = since / RAID_INTERVAL_TICKS;
  RED_OUTPOSTS.forEach(({ name, raid }, index) => {
    const at = centres[index % centres.length];
    if (!at) return;
    sendRaidFromOutpost(state, {
      number: wave * RED_OUTPOSTS.length + index + 1,
      units: raid,
      outpost: name,
      at,
      targets: [{ building: 'any' }],
    });
  });
  return [];
}

/**
 * A development scenario for trying outposts: red has two without a camp centre, each with its
 * own guards, and blue has two camps. Every so often each outpost sends a raid, each for another
 * camp; destroy an outpost's barracks to stop its infantry. Start it with `?scenario=outposts`. It
 * isn't part of a player's path.
 */
export const OUTPOSTS: Scenario = {
  name: 'outposts',
  map: OUTPOSTS_MAP,
  script: sendOutpostRaids,
  guardGroups: RED_OUTPOSTS.map(({ name, middle }) => ({
    name,
    ...fromStart(...middle),
    alertRange: OUTPOST_ALERT_RANGE,
    chaseLimit: OUTPOST_CHASE_LIMIT,
  })),
  units: [
    ...BLUE_FORCE.map(([type, x, y]): ScenarioUnit => ({
      type,
      faction: 'blue',
      ...fromStart(x, y),
    })),
    ...RED_OUTPOSTS.flatMap(({ name, guards }) =>
      guards.map(([type, x, y]): ScenarioUnit => ({
        type,
        faction: 'red',
        ...fromStart(x, y),
        guard: name,
      })),
    ),
  ],
  buildings: [
    ...BLUE_CAMPS.map(([type, x, y]): ScenarioBuilding => ({
      type,
      faction: 'blue',
      ...fromStart(x, y),
    })),
    ...RED_OUTPOSTS.flatMap(({ buildings }) =>
      buildings.map(([type, x, y]): ScenarioBuilding => ({
        type,
        faction: 'red',
        ...fromStart(x, y),
      })),
    ),
  ],
};
