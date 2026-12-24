import type { MapDefinition } from '../map/load-map';
import { type MissionScript, SCRIPTS } from '../story/script';
import { type Condition, unitNear } from '../story/triggers';
import type { Point } from '../units/unit';
import type { Scenario } from './scenario';

const WIDTH = 18;
const HEIGHT = 32;
const START = { x: 9, y: 8 };

/** Where the first goal is: a few tiles below the start, on the screen of a phone. */
export const MARK = { x: 9.5, y: 11.5 } as const satisfies Point;
/** Where the last goal is: too far away to be on the screen at the start. */
export const MEETING_POINT = { x: 9.5, y: 26.5 } as const satisfies Point;
/** How near a place a unit has to be, in tiles. */
const REACHED = 2;

const MAP: MapDefinition = {
  name: 'Goals',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === START.x && y === START.y) return 'B';
      // Only there because every map has a place for red.
      if (x === 3 && y === HEIGHT - 4) return 'R';
      return '.';
    }).join(''),
  ),
};

const noUnitLeft: Condition = ({ units }) => !units.some(({ faction }) => faction === 'blue');

const GOALS_SCRIPT: MissionScript = {
  goals: [
    [{ id: 'mark', place: () => MARK, done: unitNear(MARK, REACHED) }],
    [{ id: 'wait', seconds: 8 }],
    [
      {
        id: 'meeting',
        place: () => MEETING_POINT,
        count: ({ units }) =>
          units.filter(
            ({ faction, x, y }) =>
              faction === 'blue' && Math.hypot(x - MEETING_POINT.x, y - MEETING_POINT.y) <= REACHED,
          ).length,
        needed: 2,
      },
    ],
  ],
  lost: noUnitLeft,
};

const LONG_GOALS_SCRIPT: MissionScript = {
  goals: [
    [
      { id: 'far', place: () => MEETING_POINT, done: () => false },
      { id: 'counted', count: () => 1, needed: 12 },
      { id: 'timed', seconds: 1500 },
    ],
  ],
  lost: noUnitLeft,
};

// Added here and not in the list itself, so that they aren't part of the production build.
SCRIPTS['goals'] = GOALS_SCRIPT;
SCRIPTS['longGoals'] = LONG_GOALS_SCRIPT;

/**
 * A development scenario with three short goals, one after another: one with a place, one with a
 * countdown and one with a count, whose place is off the screen. Start it with `?scenario=goals`.
 */
export const GOALS: Scenario = {
  name: 'goals',
  map: MAP,
  uncovered: true,
  story: 'goals',
  goalTexts: {
    mark: 'Take a squad to the mark',
    wait: 'Wait for the signal',
    meeting: 'Bring both squads to the meeting point',
  },
  units: [
    { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 0 },
    { type: 'rifleInfantry', faction: 'blue', dx: 2, dy: 0 },
  ],
};

/**
 * A development scenario with as many goals at once as there can be, each as long as it can be
 * (AC-STO-003.1), and a camp centre whose menu they move aside for. Start it with
 * `?scenario=long-goals`.
 */
export const LONG_GOALS: Scenario = {
  name: 'long-goals',
  map: MAP,
  uncovered: true,
  story: 'longGoals',
  goalTexts: {
    far: 'Bring all squads to the old meeting mark',
    counted: 'Unload twelve loads of raw substrate now',
    timed: 'Hold the camp until Command sends a word',
  },
  units: [{ type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 3 }],
  buildings: [{ type: 'campCentre', faction: 'blue', dx: -1, dy: -1 }],
};
