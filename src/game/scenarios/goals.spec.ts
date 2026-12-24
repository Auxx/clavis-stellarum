import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { createMission, tick } from '../mission';
import { MAX_GOALS } from '../story/goals';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { GOALS, LONG_GOALS, MARK, MEETING_POINT } from './goals';

describe('the goals scenario', () => {
  const start = () => createMission({ scenario: GOALS, seed: 1 });
  const goals = (state: ReturnType<typeof start>) =>
    state.story?.goals.map(({ id, done }) => [id, done]);

  it('is a development scenario, found by its name, with a text for each goal', () => {
    expect(DEV_SCENARIOS[GOALS.name]).toBe(GOALS);
    expect(Object.keys(GOALS.goalTexts ?? {})).toEqual(['mark', 'wait', 'meeting']);
  });

  it('has a goal with a place, then one with a countdown, then one with a count, and is won', () => {
    const state = start();
    tick(state);
    expect(goals(state)).toEqual([['mark', false]]);
    expect(state.story?.goals[0]?.place).toEqual(MARK);
    const [first, second] = state.units;
    if (!first || !second) throw new Error('no squads');

    Object.assign(first, MARK);
    tick(state);
    expect(goals(state)).toEqual([
      ['mark', true],
      ['wait', false],
    ]);
    const wait = state.story?.goals[1]?.ticksLeft ?? 0;
    expect(wait).toBe(secondsToTicks(8));

    for (let i = 0; i < wait; i++) tick(state);
    expect(state.story?.goals.at(-1)).toMatchObject({
      id: 'meeting',
      done: false,
      count: { now: 0, needed: 2 },
      place: MEETING_POINT,
    });

    Object.assign(first, MEETING_POINT);
    tick(state);
    expect(state.story?.goals.at(-1)?.count?.now).toBe(1);
    Object.assign(second, { x: MEETING_POINT.x + 1, y: MEETING_POINT.y });
    tick(state);
    expect(goals(state)?.at(-1)).toEqual(['meeting', true]);
    expect(state.story?.endsAt).not.toBeNull();
  });

  it('is lost without units', () => {
    const state = start();
    for (const unit of state.units) unit.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });
});

describe('the long goals scenario', () => {
  it('has as many goals at once as there can be, each as long as it can be', () => {
    expect(DEV_SCENARIOS[LONG_GOALS.name]).toBe(LONG_GOALS);
    const state = createMission({ scenario: LONG_GOALS, seed: 1 });
    tick(state);
    expect(state.story?.goals).toHaveLength(MAX_GOALS);
    for (const { id, done } of state.story?.goals ?? []) {
      expect(done).toBe(false);
      expect(LONG_GOALS.goalTexts?.[id]).toHaveLength(VALUES.story.maxGoalLength);
    }
  });
});
