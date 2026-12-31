import { afterEach, describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { TICK_RATE } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import type { ScenarioBuilding, ScenarioUnit } from '../scenarios/scenario';
import { TEST_MISSION } from '../scenarios/test-mission';
import { runTicks } from '../testing/run-ticks';
import { happenedNow, missionWithScript } from '../testing/story';
import { VALUES } from '../values';
import { checkScript, SCRIPTS } from './script';
import { after, unitNear } from './triggers';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

afterEach(() => {
  delete SCRIPTS['test'];
});

const SQUAD: ScenarioUnit = { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 0 };
const RED_CAMP: ScenarioBuilding = {
  type: 'campCentre',
  faction: 'red',
  dx: 0,
  dy: 0,
  from: 'red',
};
const LAST_WORDS = VALUES.story.lastWords * TICK_RATE;
const noUnits = (state: MissionState) => !state.units.some(({ faction }) => faction === 'blue');
const wonAt = (at: number) => [{ id: 'a', done: ({ tick }: MissionState) => tick >= at }];

describe('the story in the state', () => {
  it('goes on in the same way in a copy, at any point (A-1.13)', () => {
    const state = missionWithScript(
      {
        goals: [
          [{ id: 'reach', done: unitNear({ x: 8.5, y: 12.5 }, 1) }],
          [
            { id: 'wait', seconds: 3 },
            { id: 'count', count: ({ tick }) => Math.floor(tick / 40), needed: 5 },
          ],
        ],
        triggers: [
          { name: 'halfway', when: after(1, 'reach') },
          { name: 'later', when: after(4, 'halfway') },
        ],
      },
      { units: [SQUAD] },
    );
    const order = { type: 'move', faction: 'blue', unitIds: [1], x: 8.5, y: 12.5 } as const;
    tick(state, [order]);
    const copies: MissionState[] = [];
    while (!state.result && state.tick < 2000) {
      if (state.tick % 40 === 1) copies.push(structuredClone(state));
      tick(state);
    }
    expect(state.result?.outcome).toBe('won');
    expect(copies.length).toBeGreaterThan(10);
    for (const copy of copies) {
      expect(structuredClone(copy)).toStrictEqual(copy);
      runTicks(copy, state.tick - copy.tick);
      expect(copy).toStrictEqual(state);
    }
  });

  it('leaves the practice battle without a story (AC-TUT-005.1)', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(state.story).toBeNull();
    runTicks(state, 20);
    expect(state.story).toBeNull();
    expect(happenedNow(state)).toEqual([]);
  });

  it('fails with the name of a script that is not in the list', () => {
    expect(() =>
      createMission({ scenario: { ...TEST_MISSION, story: 'missing' }, seed: 1 }),
    ).toThrow('missing');
    expect(() =>
      createMission({ scenario: { ...TEST_MISSION, story: 'toString' }, seed: 1 }),
    ).toThrow('toString');
  });
});

describe('a script with a mistake', () => {
  const lost = () => false;
  const goal = (id: string) => ({ id, done: () => false });

  it('may have 1 to 3 goals at once (AC-STO-003.1)', () => {
    const three = [goal('a'), goal('b'), goal('c')];
    expect(() => checkScript('one', { goals: [three], lost })).not.toThrow();
    expect(() => checkScript('one', { goals: [[...three, goal('d')]], lost })).toThrow('one');
    expect(() => checkScript('one', { goals: [[goal('a')], []], lost })).toThrow('one');
    expect(() => checkScript('one', { goals: [], lost })).toThrow('one');
  });

  it('may not use a name twice, for goals or what happens', () => {
    expect(() => checkScript('one', { goals: [[goal('a')], [goal('a')]], lost })).toThrow('"a"');
    expect(() =>
      checkScript('one', { goals: [[goal('a')]], triggers: [{ name: 'a', when: lost }], lost }),
    ).toThrow('"a"');
  });

  it('is refused when its mission is created', () => {
    expect(() => missionWithScript({ goals: [] })).toThrow('test');
  });

  it('is none of those in the game', () => {
    for (const [name, script] of Object.entries(SCRIPTS)) checkScript(name, script);
  });
});

describe('winning a mission with goals (AC-TUT-001.3)', () => {
  it("comes with the last goal and not with the end of red's camp centre", () => {
    const state = missionWithScript({ goals: [wonAt(10)] }, { buildings: [RED_CAMP] });
    for (const building of state.buildings) building.health = 0;
    runTicks(state, 9);
    expect(state.buildings).toEqual([]);
    expect(state.story?.endsAt).toBeNull();
    runTicks(state, LAST_WORDS);
    expect(state.result).toBeUndefined();
    runTicks(state, 1);
    expect(state.result?.outcome).toBe('won');
  });
});

describe('losing a mission with goals (AC-TUT-001.3)', () => {
  it('follows the rule of the script', () => {
    const state = missionWithScript({ goals: [wonAt(1000)], lost: noUnits }, { units: [SQUAD] });
    runTicks(state, 3);
    expect(state.result).toBeUndefined();
    for (const unit of state.units) unit.health = 0;
    runTicks(state, 1);
    expect(state.result).toMatchObject({ outcome: 'lost', ticks: 4, unitsLost: 1 });
  });

  it('does not follow the rules of the practice battle', () => {
    const state = missionWithScript(
      { goals: [wonAt(1000)] },
      { units: [SQUAD, { ...SQUAD, type: 'mobileCamp', dx: 3 }] },
    );
    for (const unit of state.units) if (unit.type === 'mobileCamp') unit.health = 0;
    runTicks(state, 3);
    expect(state.units).toHaveLength(1);
    expect(state.result).toBeUndefined();
  });

  it('gives way to the last goal in the same tick (D-30.3)', () => {
    const state = missionWithScript({ goals: [wonAt(5)], lost: noUnits }, { units: [SQUAD] });
    runTicks(state, 4);
    for (const unit of state.units) unit.health = 0;
    runTicks(state, 1);
    expect(state.units).toEqual([]);
    expect(state.result).toBeUndefined();
    runTicks(state, LAST_WORDS);
    expect(state.result?.outcome).toBe('won');
  });

  it('comes before a goal that is not the last one', () => {
    const state = missionWithScript(
      { goals: [wonAt(5), [{ id: 'b', done: () => false }]], lost: noUnits },
      { units: [SQUAD] },
    );
    runTicks(state, 4);
    for (const unit of state.units) unit.health = 0;
    runTicks(state, 1);
    expect(state.result?.outcome).toBe('lost');
  });
});

describe('the last words', () => {
  it('last 30 seconds at most', () => {
    expect(VALUES.story.lastWords).toBe(30);
    const state = missionWithScript({ goals: [wonAt(5)] });
    runTicks(state, 5 + LAST_WORDS - 1);
    expect(state.result).toBeUndefined();
    runTicks(state, 1);
    expect(state.result).toMatchObject({ outcome: 'won', ticks: 5 + LAST_WORDS });
  });

  it('last longer in a mission with more to say', () => {
    const state = missionWithScript({ goals: [wonAt(5)], lastWords: 40 });
    runTicks(state, 5 + 40 * TICK_RATE - 1);
    expect(state.result).toBeUndefined();
    runTicks(state, 1);
    expect(state.result?.outcome).toBe('won');
  });

  it('end with the command that says they were heard', () => {
    const state = missionWithScript({ goals: [wonAt(5)] });
    runTicks(state, 30);
    expect(state.result).toBeUndefined();
    tick(state, [{ type: 'storyHeard' }]);
    expect(state.result).toMatchObject({ outcome: 'won', ticks: 31 });
  });

  it('are not over because of a command from before the last goal', () => {
    const state = missionWithScript({ goals: [wonAt(5)] });
    runTicks(state, 10, [
      { tick: 3, command: { type: 'storyHeard' } },
      // The commands of a tick come before its goals.
      { tick: 5, command: { type: 'storyHeard' } },
    ]);
    expect(state.result).toBeUndefined();
  });

  it('can not be lost', () => {
    const state = missionWithScript({ goals: [wonAt(5)], lost: noUnits }, { units: [SQUAD] });
    runTicks(state, 10);
    for (const unit of state.units) unit.health = 0;
    runTicks(state, LAST_WORDS - 6);
    expect(state.units).toEqual([]);
    expect(state.result).toBeUndefined();
    runTicks(state, 1);
    expect(state.result?.outcome).toBe('won');
  });

  it('still let things happen', () => {
    const state = missionWithScript({
      goals: [wonAt(5)],
      triggers: [{ name: 'later', when: after(2, 'a') }],
    });
    runTicks(state, 5 + 2 * TICK_RATE);
    expect(happenedNow(state)).toEqual(['later']);
  });

  it('are ignored as a command in a mission without a story', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    tick(state, [{ type: 'storyHeard' }]);
    expect(state.result).toBeUndefined();
  });
});

describe('what a script does when something happens', () => {
  it('is done once, in the tick it happens', () => {
    const state = missionWithScript({
      goals: [[{ id: 'a', done: () => false }]],
      triggers: [
        {
          name: 'gift',
          when: ({ tick }) => tick >= 3,
          then: (mission) => {
            placeBuilding(mission, 'gunTurret', 'blue', 5, 5, { finished: true });
          },
        },
      ],
    });
    runTicks(state, 2);
    expect(state.buildings).toHaveLength(0);
    runTicks(state, 1);
    expect(state.buildings).toHaveLength(1);
    runTicks(state, 5);
    expect(state.buildings).toHaveLength(1);
  });
});
