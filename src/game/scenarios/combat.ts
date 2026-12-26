import type { Faction } from '../faction';
import type { UnitType } from '../values';
import type { Scenario, ScenarioUnit } from './scenario';
import { TEST_MISSION } from './test-mission';

/** One side's line-up: where each unit stands, towards the enemy and down from the start. */
const LINE_UP: readonly { type: UnitType; forward: number; dy: number }[] = [
  { type: 'mainTank', forward: 1, dy: -1 },
  { type: 'mainTank', forward: 1, dy: 1 },
  { type: 'rifleInfantry', forward: 0, dy: -2 },
  { type: 'rifleInfantry', forward: 0, dy: 0 },
  { type: 'rocketInfantry', forward: 0, dy: 1 },
  { type: 'rocketInfantry', forward: 0, dy: 2 },
];

/** Where blue's rear stands, in tiles from its start, to leave room for red on open ground. */
const BLUE_REAR = -2;
/** How far red's rear is from blue's, in tiles. The fronts are out of range of each other. */
const APART = 10;

function side(faction: Faction, start: number, towards: number): ScenarioUnit[] {
  return LINE_UP.map(({ type, forward, dy }) => ({
    type,
    faction,
    dx: start + towards * forward,
    dy,
    angle: towards > 0 ? 0 : Math.PI,
  }));
}

/**
 * A development scenario for trying combat by hand: a few units of each side that face each other,
 * and an arc bot for blue. Start it from the list of `?test`. It isn't part of a player's path.
 */
export const COMBAT: Scenario = {
  name: 'combat',
  map: TEST_MISSION.map,
  units: [
    ...side('blue', BLUE_REAR, 1),
    { type: 'arcBot', faction: 'blue', dx: BLUE_REAR + 1, dy: 0, angle: 0 },
    ...side('red', BLUE_REAR + APART, -1),
  ],
};
