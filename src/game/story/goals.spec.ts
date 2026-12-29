import { afterEach, describe, expect, it } from 'vitest';
import { buildingsOf } from '../buildings/queries';
import { placeBuilding } from '../buildings/building';
import { TICK_RATE } from '../clock';
import type { MissionState } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { happenedNow, missionWithScript } from '../testing/story';
import type { GoalRule } from './goals';
import { SCRIPTS } from './script';

afterEach(() => {
  delete SCRIPTS['test'];
});

const turrets = (state: MissionState) => buildingsOf(state, 'blue', 'gunTurret').length;
const addTurret = (state: MissionState, x: number) =>
  placeBuilding(state, 'gunTurret', 'blue', x, 5, { finished: true });

/** A goal that is done from a tick on. */
const from = (id: string, tick: number): GoalRule => ({ id, done: (state) => state.tick >= tick });
const never = (id: string): GoalRule => ({ id, done: () => false });

const goalsOf = (state: MissionState) => {
  if (!state.story) throw new Error('no story');
  return state.story.goals;
};
const doneOf = (state: MissionState) => goalsOf(state).map(({ id, done }) => [id, done]);

describe('goals one after another (AC-TUT-001.4)', () => {
  it('shows only the first ones when the mission opens, none of them done', () => {
    const state = missionWithScript({ goals: [[from('a', 0)], [never('b')]] });
    expect(goalsOf(state)).toEqual([
      { id: 'a', done: false, count: null, ticksLeft: null, place: null, otherPlaces: [] },
    ]);
  });

  it('brings up the next ones only when all current ones are done', () => {
    const state = missionWithScript({ goals: [[from('a', 2), from('b', 4)], [never('c')]] });
    runTicks(state, 3);
    expect(doneOf(state)).toEqual([
      ['a', true],
      ['b', false],
    ]);
    runTicks(state, 1);
    expect(doneOf(state)).toEqual([
      ['a', true],
      ['b', true],
      ['c', false],
    ]);
  });

  it('counts what is already true at once, for several goals in a row', () => {
    const state = missionWithScript({
      goals: [[from('a', 3)], [from('b', 1)], [from('c', 2)], [never('d')]],
    });
    runTicks(state, 2);
    expect(doneOf(state)).toEqual([['a', false]]);
    runTicks(state, 1);
    expect(doneOf(state)).toEqual([
      ['a', true],
      ['b', true],
      ['c', true],
      ['d', false],
    ]);
    expect(happenedNow(state)).toEqual(['a', 'b', 'c']);
  });

  it('keeps a goal done when what it asked for is no longer true', () => {
    const state = missionWithScript({
      goals: [[{ id: 'a', done: ({ tick }) => tick === 1 }, never('b')]],
    });
    runTicks(state, 2);
    expect(doneOf(state)).toEqual([
      ['a', true],
      ['b', false],
    ]);
  });
});

describe('a count (AC-STO-003.2)', () => {
  const twoTurrets: GoalRule = { id: 'turrets', count: turrets, needed: 2 };

  it('follows what the player has, down as well as up', () => {
    const state = missionWithScript({ goals: [[twoTurrets]] });
    expect(goalsOf(state)[0]?.count).toEqual({ now: 0, needed: 2 });
    const turret = addTurret(state, 5);
    runTicks(state, 1);
    expect(goalsOf(state)[0]?.count).toEqual({ now: 1, needed: 2 });
    turret.health = 0;
    runTicks(state, 1);
    expect(goalsOf(state)[0]?.count).toEqual({ now: 0, needed: 2 });
  });

  it('is done at the number needed, and then stands still', () => {
    const state = missionWithScript({ goals: [[twoTurrets, never('b')]] });
    const turret = addTurret(state, 5);
    addTurret(state, 7);
    addTurret(state, 9);
    runTicks(state, 1);
    // Never more than what is needed, so it doesn't read 3/2.
    expect(goalsOf(state)[0]).toMatchObject({ done: true, count: { now: 2, needed: 2 } });
    turret.health = 0;
    runTicks(state, 1);
    expect(goalsOf(state)[0]).toMatchObject({ done: true, count: { now: 2, needed: 2 } });
  });

  it('has the count from the start when its goal comes up', () => {
    const state = missionWithScript({ goals: [[from('a', 1)], [twoTurrets]] });
    addTurret(state, 5);
    runTicks(state, 1);
    expect(goalsOf(state)[1]?.count).toEqual({ now: 1, needed: 2 });
  });
});

describe('a goal told in percent (AC-STO-003.2)', () => {
  it('has it from when it comes up, and is done at 100', () => {
    const state = missionWithScript({
      goals: [[from('a', 1)], [{ id: 'part', percent: ({ tick }) => Math.min(97 + tick, 100) }]],
    });
    runTicks(state, 1);
    expect(goalsOf(state)[1]).toMatchObject({ done: false, percent: 98, count: null });
    runTicks(state, 1);
    expect(goalsOf(state)[1]).toMatchObject({ done: false, percent: 99 });
    runTicks(state, 1);
    expect(goalsOf(state)[1]).toMatchObject({ done: true, percent: 100 });
    expect(goalsOf(state)[0]).not.toHaveProperty('percent');
  });
});

describe('a countdown (AC-STO-003.2)', () => {
  it('runs in mission time from when its goal comes up, and is done at 0', () => {
    const state = missionWithScript({ goals: [[from('a', 5)], [{ id: 'wait', seconds: 2 }]] });
    runTicks(state, 5);
    expect(goalsOf(state)[1]).toMatchObject({ done: false, ticksLeft: 2 * TICK_RATE });
    runTicks(state, 1);
    expect(goalsOf(state)[1]?.ticksLeft).toBe(2 * TICK_RATE - 1);
    runTicks(state, 2 * TICK_RATE - 2);
    expect(goalsOf(state)[1]).toMatchObject({ done: false, ticksLeft: 1 });
    runTicks(state, 1);
    expect(goalsOf(state)[1]).toMatchObject({ done: true, ticksLeft: 0 });
  });

  it('starts with the mission for a first goal', () => {
    const state = missionWithScript({ goals: [[{ id: 'wait', seconds: 1 }]] });
    expect(goalsOf(state)[0]?.ticksLeft).toBe(TICK_RATE);
    runTicks(state, TICK_RATE - 1);
    expect(goalsOf(state)[0]?.done).toBe(false);
    runTicks(state, 1);
    expect(goalsOf(state)[0]?.done).toBe(true);
  });

  it('of no time at all is done at once', () => {
    const state = missionWithScript({ goals: [[{ id: 'wait', seconds: 0 }, never('b')]] });
    runTicks(state, 1);
    expect(goalsOf(state)[0]).toMatchObject({ done: true, ticksLeft: 0 });
  });

  it('goes on while another goal is still to do, and stands still once it is over', () => {
    const state = missionWithScript({ goals: [[{ id: 'wait', seconds: 1 }, never('b')]] });
    runTicks(state, TICK_RATE + 5);
    expect(goalsOf(state)[0]).toMatchObject({ done: true, ticksLeft: 0 });
  });
});

describe('the place of a goal (AC-STO-003.3)', () => {
  it('stays where a unit was when the goal was done, although the unit goes on', () => {
    const state = missionWithScript(
      { goals: [[{ ...from('a', 1), place: ({ units }) => units[0] ?? null }, never('b')]] },
      { units: [{ type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 0 }] },
    );
    runTicks(state, 1);
    const [unit] = state.units;
    if (!unit) throw new Error('no unit');
    unit.x = 20.5;
    expect(goalsOf(state)[0]?.place).toEqual({ x: 2.5, y: 12.5 });
  });

  it('is where the script says, and follows what moves until the goal is done', () => {
    const state = missionWithScript({
      goals: [[{ ...from('a', 3), place: ({ tick }) => ({ x: tick, y: 7 }) }, never('b')]],
    });
    expect(goalsOf(state)[0]?.place).toEqual({ x: 0, y: 7 });
    runTicks(state, 2);
    expect(goalsOf(state)[0]?.place).toEqual({ x: 2, y: 7 });
    runTicks(state, 3);
    expect(goalsOf(state)[0]?.place).toEqual({ x: 3, y: 7 });
    expect(goalsOf(state)[1]?.place).toBeNull();
  });
});

describe('the places of a goal (AC-STO-003.8)', () => {
  it('can be several, which follow the mission', () => {
    const places = [
      { x: 3, y: 4 },
      { x: 5, y: 6 },
    ];
    const state = missionWithScript({
      goals: [
        [
          {
            ...never('a'),
            place: () => ({ x: 1, y: 2 }),
            otherPlaces: ({ tick }) => (tick < 5 ? places : []),
          },
          never('b'),
        ],
      ],
    });
    expect(goalsOf(state).map(({ place, otherPlaces }) => [place, otherPlaces])).toEqual([
      [{ x: 1, y: 2 }, places],
      [null, []],
    ]);
    runTicks(state, 5);
    expect(goalsOf(state)[0]).toMatchObject({ place: { x: 1, y: 2 }, otherPlaces: [] });
  });
});
