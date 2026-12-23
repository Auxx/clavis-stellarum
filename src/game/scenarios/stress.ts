import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { FACTIONS, type Faction } from '../faction';
import type { MissionState } from '../mission';
import { createUnit, type Point } from '../units/unit';
import { type BuildingType, type UnitType, VALUES } from '../values';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** The columns of a group, from the first to the last. Each is a list of types, one tile apart. */
type LineUp = readonly (readonly UnitType[])[];

/**
 * The 20 units of a side that keep moving, in 4 columns of 5. Each group has one type only:
 * units of different speeds drift apart, until some are always at one of the ends and the
 * group keeps turning round.
 */
const MOVERS: Record<Faction, UnitType> = { blue: 'mainTank', red: 'rifleInfantry' };

/**
 * How many of a group must have arrived before all of it turns round. With fewer, the
 * group spreads out more on every trip. With more, too many stand and wait.
 */
const TURN_WHEN_ARRIVED = 5;

/** The 10 units of a side that fight, the front first. */
const FIGHTERS: LineUp = [
  ['rifleInfantry', 'mainTank', 'rifleInfantry', 'mainTank', 'rifleInfantry'],
  ['rocketInfantry', 'rocketInfantry', 'rocketInfantry', 'rocketInfantry', 'rocketInfantry'],
];

/** The 10 units of a side that stand still. */
const IDLE: LineUp = [
  ['mobileCamp', 'harvester'],
  ['mainTank', 'mainTank'],
  ['harvester', 'mainTank'],
  ['rifleInfantry', 'rocketInfantry'],
  ['rocketInfantry', 'rifleInfantry'],
];

/**
 * Where each side's groups are, in tiles from the start of blue. The two lines of
 * fighters are in range of each other and of nobody else.
 */
const PLACES: Record<
  Faction,
  { ends: readonly [Point, Point]; front: Point; towards: 1 | -1; idle: Point }
> = {
  blue: {
    ends: [
      { x: -3, y: -20 },
      { x: -3, y: 20 },
    ],
    front: { x: 3, y: -2 },
    towards: 1,
    idle: { x: 2, y: 11 },
  },
  red: {
    ends: [
      { x: 49, y: -20 },
      { x: 49, y: 20 },
    ],
    front: { x: 7, y: -2 },
    towards: -1,
    idle: { x: 38, y: 0 },
  },
};

/** The units of a group: `columnStep` tiles from one column to the next, `rowStep` down a column. */
function group(
  faction: Faction,
  lineUp: LineUp,
  from: Point,
  columnStep: number,
  rowStep: number,
  angle = 0,
): ScenarioUnit[] {
  return lineUp.flatMap((types, column) =>
    types.map((type, row) => ({
      type,
      faction,
      dx: from.x + column * columnStep,
      dy: from.y + row * rowStep,
      angle,
    })),
  );
}

const movers = FACTIONS.map((faction) => {
  const [north] = PLACES[faction].ends;
  const lineUp = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => MOVERS[faction]));
  return group(faction, lineUp, { x: north.x - 1, y: north.y - 2 }, 1, 1);
});

const fighters = FACTIONS.flatMap((faction) => {
  const { front, towards } = PLACES[faction];
  return group(faction, FIGHTERS, front, -towards, 1, towards > 0 ? 0 : Math.PI);
});

/**
 * The camp of each side, finished, from the top-left tile of each building. Blue's is
 * measured from `B`, between its fighters and its idle units, and by its substrate field.
 * Red's is measured from `R`, north of its idle units, and its refinery is below its field.
 * None is on the way of the moving groups or the fighters.
 */
const CAMPS: Record<Faction, { from: 'blue' | 'red'; at: [BuildingType, number, number][] }> = {
  blue: {
    from: 'blue',
    at: [
      ['campCentre', 7, 3],
      ['substrateRefinery', 5, 7],
      ['fuelPlant', 11, 4],
      ['fuelPlant', 11, 7],
      ['barracks', 8, 7],
      ['gunTurret', 12, 10],
    ],
  },
  red: {
    from: 'red',
    at: [
      ['campCentre', -8, -8],
      ['substrateRefinery', -3, 11],
      ['fuelPlant', -4, -8],
      ['fuelPlant', -4, -5],
      ['barracks', -8, -4],
      ['gunTurret', -11, -2],
    ],
  },
};

const buildings: ScenarioBuilding[] = FACTIONS.flatMap((faction) =>
  CAMPS[faction].at.map(([type, dx, dy]) => ({ type, faction, dx, dy, from: CAMPS[faction].from })),
);

/** Seconds into the mission when the first flare starts, so that a run of the scenario has one. */
const FLARE_AT = 10;

const units: ScenarioUnit[] = [
  // First, so that the script knows them by their ids, which count up from 1.
  ...movers.flat(),
  ...fighters,
  ...FACTIONS.flatMap((faction) => group(faction, IDLE, PLACES[faction].idle, 2, 2)),
];

/**
 * Sends each moving group back and forth. All of it turns round as soon as enough have
 * arrived, so that few stand and wait.
 */
function turnMovers(state: MissionState): Command[] {
  const commands: Command[] = [];
  const { blueStart } = state.map;
  let firstId = 1;
  FACTIONS.forEach((faction, i) => {
    const size = movers[i]?.length ?? 0;
    const from = firstId;
    firstId += size;
    const isMover = (id: number) => id >= from && id < from + size;
    const arrived = state.units.filter(({ id, travel }) => isMover(id) && travel === null);
    const [first] = arrived;
    if (!first || arrived.length < TURN_WHEN_ARRIVED) return;
    const [north, south] = PLACES[faction].ends;
    const middle = blueStart.y + (north.y + south.y) / 2;
    const end = first.y < middle ? south : north;
    commands.push({
      type: 'move',
      faction,
      unitIds: Array.from({ length: size }, (_, n) => from + n),
      x: blueStart.x + end.x + 0.5,
      y: blueStart.y + end.y + 0.5,
    });
  });
  return commands;
}

/**
 * Brings the first flare forward, because the real one comes after five minutes. Later
 * flares come as in a mission.
 */
function startFlareSoon(state: MissionState): void {
  const startTick = secondsToTicks(FLARE_AT);
  state.flare = { startTick, endTick: startTick + secondsToTicks(VALUES.flares.length) };
}

/** Puts a new unit in the place of each fighter that fell. */
function replaceFallen(state: MissionState): void {
  // Checked first because it is so in nearly every tick.
  if (state.units.length >= units.length) return;
  for (const { type, faction, dx, dy, angle = 0 } of fighters) {
    // A fighter may only have been ordered away by hand, and then nobody is missing.
    const same = (unit: { type: UnitType; faction: Faction }) =>
      unit.type === type && unit.faction === faction;
    if (state.units.filter(same).length >= units.filter(same).length) continue;
    const x = state.map.blueStart.x + dx + 0.5;
    const y = state.map.blueStart.y + dy + 0.5;
    if (state.units.some((unit) => Math.hypot(unit.x - x, unit.y - y) < 0.5)) continue;
    const unit = createUnit(state, type, faction, x, y);
    unit.hullAngle = unit.prevHullAngle = angle;
    unit.turretAngle = unit.prevTurretAngle = angle;
  }
}

/**
 * A development scenario with the full load of AC-APP-004.1: 80 units, of which 40 keep
 * moving and 20 keep fighting, with a camp for each side whose harvesters work, fog and
 * a flare in the first minute. Start it with `?scenario=stress`, and add `&debug` to see
 * how it runs. It isn't part of a player's path.
 */
export const STRESS: Scenario = {
  name: 'stress',
  map: TEST_MISSION.map,
  units,
  buildings,
  script: (state) => {
    replaceFallen(state);
    if (state.tick === 0) startFlareSoon(state);
    return turnMovers(state);
  },
};
