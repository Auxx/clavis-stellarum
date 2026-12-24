import type { Command } from '../commands';
import type { MapDefinition } from '../map/load-map';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import type { Scenario, ScenarioBuilding } from './scenario';

/** Narrow enough that a phone shows the whole width at the zoom a mission starts with. */
const WIDTH = 18;
/** Each shape of wall has a block of 3 x 3 tiles, and a tile of ground round it. */
const PITCH = 4;
const COLUMNS = 4;
/** Where the first block of each faction's sheet of shapes starts, in rows. */
const BLUE_TOP = 14;
const RED_TOP = 30;
const HEIGHT = 51;
/** Blue's finished camp centre, with room round it for a line of walls, and red's at the bottom. */
const START = { x: 6, y: 2 };
const RED_START = { x: 6, y: 47 };
/** The line that blue's camp centre constructs at the start, 6 walls across. */
export const LINE = { from: { x: 4, y: 8 }, to: { x: 9, y: 8 } } as const satisfies {
  from: TilePosition;
  to: TilePosition;
};

/** A rock in reach of blue's camp centre, to draw a line of walls across (AC-BLD-006.2). */
export const ROCK = { x: 9, y: 11 } as const satisfies TilePosition;

const MAP: MapDefinition = {
  name: 'Walls',
  rows: Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return '#';
      if (x === ROCK.x && y === ROCK.y) return '#';
      if (x === START.x && y === START.y) return 'B';
      if (x === RED_START.x && y === RED_START.y) return 'R';
      return '.';
    }).join(''),
  ),
};

/** The side of a wall that each bit of its shape joins, as a step from its tile. */
const SIDES = [
  { bit: 1, dx: 0, dy: -1 },
  { bit: 2, dx: 1, dy: 0 },
  { bit: 4, dx: 0, dy: 1 },
  { bit: 8, dx: -1, dy: 0 },
] as const;

/** The walls of one faction's sheet: for each shape from 0 to 15, a wall with a wall on each side the shape joins. */
function sheet(faction: ScenarioBuilding['faction'], top: number): ScenarioBuilding[] {
  return Array.from({ length: COLUMNS * COLUMNS }, (_, shape) => {
    const x = 2 + PITCH * (shape % COLUMNS);
    const y = top + 1 + PITCH * Math.floor(shape / COLUMNS);
    const places = [{ dx: 0, dy: 0 }, ...SIDES.filter(({ bit }) => (shape & bit) !== 0)].map(
      ({ dx, dy }) => ({ x: x + dx, y: y + dy }),
    );
    return places.map(({ x, y }): ScenarioBuilding => ({
      type: 'wall',
      faction,
      dx: x - START.x,
      dy: y - START.y,
    }));
  }).flat();
}

/** Sends the line of walls once, at the start, so that they can be watched rising one after another. */
function constructLine(state: MissionState): Command[] {
  if (state.tick !== 0) return [];
  return [{ type: 'constructWalls', faction: 'blue', from: LINE.from, to: LINE.to }];
}

/**
 * A development scenario that shows all 16 ways a wall joins up with those beside it, finished,
 * in both colours: blue's above red's, each shape with the walls it joins to. Blue's camp
 * centre at the top constructs a line of six walls as the mission starts, to watch them rise
 * one after another (AC-BLD-006.3), and can be given more lines, such as
 * one across the rock below it. The map is uncovered. Start
 * it with `?scenario=walls`. It isn't part of a player's path.
 */
export const WALLS: Scenario = {
  name: 'walls',
  map: MAP,
  uncovered: true,
  units: [],
  script: constructLine,
  buildings: [
    { type: 'campCentre', faction: 'blue', dx: 0, dy: 0 },
    {
      type: 'campCentre',
      faction: 'red',
      dx: RED_START.x - START.x,
      dy: RED_START.y - START.y,
    },
    ...sheet('blue', BLUE_TOP),
    ...sheet('red', RED_TOP),
  ],
};
