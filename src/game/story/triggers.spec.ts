import { afterEach, describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { FlareSchedule } from '../economy/flares';
import type { ScenarioUnit } from '../scenarios/scenario';
import { runTicks } from '../testing/run-ticks';
import { happenedNow, missionWithScript } from '../testing/story';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { sendPack } from '../wildlife/packs';
import type { GoalRule } from './goals';
import { SCRIPTS } from './script';
import {
  after,
  all,
  any,
  buildingFinished,
  type Condition,
  every,
  happened,
  noFlareComing,
  noFlareUnderWay,
  noPackLeft,
  not,
  slabProvoked,
  unitNear,
  unitSeen,
} from './triggers';

afterEach(() => {
  delete SCRIPTS['test'];
});

const GOALS: GoalRule[][] = [
  [{ id: 'goal', done: ({ tick }) => tick >= 10 }],
  [{ id: 'end', done: () => false }],
];
const SQUAD: ScenarioUnit = { type: 'rifleInfantry', faction: 'blue', dx: 0, dy: 0 };

/** A mission in which one thing, named `it`, can happen. */
const missionWhere = (when: Condition, units: ScenarioUnit[] = [], covered = false) =>
  missionWithScript({ goals: GOALS, triggers: [{ name: 'it', when }] }, { units, covered });

describe('what happens in a mission', () => {
  it('happens once, is recorded as an event and stays known', () => {
    const state = missionWhere(({ tick }) => tick === 3 || tick === 5);
    runTicks(state, 2);
    expect(state.story?.happened['it']).toBeNull();
    runTicks(state, 1);
    expect(state.events).toEqual([{ type: 'happened', name: 'it' }]);
    expect(state.story?.happened['it']).toBe(3);
    runTicks(state, 1);
    expect(state.events).toEqual([]);
    runTicks(state, 1);
    expect(state.events).toEqual([]);
    expect(state.story?.happened['it']).toBe(3);
  });

  it('comes after the goals of the tick, and in the order of the script', () => {
    const state = missionWithScript({
      goals: GOALS,
      triggers: [
        { name: 'first', when: happened('goal') },
        { name: 'second', when: happened('first') },
        { name: 'third', when: happened('fourth') },
        { name: 'fourth', when: happened('goal') },
      ],
    });
    runTicks(state, 10);
    expect(happenedNow(state)).toEqual(['goal', 'first', 'second', 'fourth']);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['third']);
  });
});

describe('something that can happen again', () => {
  const script = {
    goals: GOALS,
    triggers: [
      {
        name: 'again',
        when: ({ tick }: { tick: number }) => tick % 10 === 3,
        until: ({ tick }: { tick: number }) => tick % 10 === 6,
      },
    ],
  };

  it('happens once until it is over, and then anew', () => {
    const state = missionWithScript(script);
    const ticks: number[] = [];
    for (let i = 0; i < 30; i++) {
      runTicks(state, 1);
      if (happenedNow(state).includes('again')) ticks.push(state.tick);
    }
    expect(ticks).toEqual([3, 13, 23]);
  });

  it('counts as not having happened in between', () => {
    const state = missionWithScript(script);
    runTicks(state, 5);
    expect(state.story?.happened['again']).toBe(3);
    runTicks(state, 1);
    expect(state.story?.happened['again']).toBeNull();
  });
});

describe('conditions put together', () => {
  it('are all true, or one is not', () => {
    const state = missionWhere(() => false);
    const [yes, no] = [() => true, () => false];
    expect(all()(state)).toBe(true);
    expect(all(yes, yes)(state)).toBe(true);
    expect(all(yes, no)(state)).toBe(false);
    expect(not(no)(state)).toBe(true);
    expect(not(yes)(state)).toBe(false);
  });
});

describe('animals', () => {
  it('has a slab provoked while it is after somebody', () => {
    const state = missionWhere(() => false);
    const slab = createUnit(state, 'slab', 'wildlife', 12.5, 12.5);
    expect(slabProvoked(state)).toBe(false);
    createUnit(state, 'rifleInfantry', 'blue', 12.5, 13.8);
    runTicks(state, 1);
    expect(slab.grazing?.mood).toBe('provoked');
    expect(slabProvoked(state)).toBe(true);
  });

  it('has no pack left once the last nipper is gone', () => {
    const state = missionWhere(() => false);
    expect(noPackLeft(state)).toBe(true);
    createUnit(state, 'harvester', 'blue', 30.5, 12.5);
    const nest = { x: 5, y: 5 };
    state.map.nests.push(nest);
    sendPack(state, nest, 4);
    runTicks(state, 1);
    expect(noPackLeft(state)).toBe(false);
    for (const unit of state.units) if (unit.type === 'nipper') unit.health = 0;
    runTicks(state, 2);
    expect(noPackLeft(state)).toBe(true);
  });
});

describe('a unit near a place', () => {
  it("counts the player's units up to the distance", () => {
    const place = { x: 12.5, y: 12.5 };
    const state = missionWhere(unitNear(place, 3));
    createUnit(state, 'mainTank', 'red', 12.5, 12.5);
    createUnit(state, 'rifleInfantry', 'blue', 9.4, 12.5);
    // Without this they would fight.
    for (const unit of state.units) unit.nextShotTick = Infinity;
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual([]);
    createUnit(state, 'rifleInfantry', 'blue', 12.5, 15.5);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });
});

describe('a building finished', () => {
  it("counts the player's finished buildings of the type", () => {
    const state = missionWhere(buildingFinished('gunTurret', 2));
    placeBuilding(state, 'gunTurret', 'red', 40, 5, { finished: true });
    placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    placeBuilding(state, 'gunTurret', 'blue', 8, 5, { finished: true });
    const rising = placeBuilding(state, 'gunTurret', 'blue', 10, 5, { finished: false });
    runTicks(state, 1);
    expect(rising.finished).toBe(false);
    expect(happenedNow(state)).toEqual([]);
    rising.builtTicks = secondsToTicks(VALUES.buildings.gunTurret.buildTime) - 1;
    runTicks(state, 1);
    expect(rising.finished).toBe(true);
    expect(happenedNow(state)).toEqual(['it']);
  });

  it('is content with one, if no number is given', () => {
    const state = missionWhere(buildingFinished('fuelPlant'));
    placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });
});

describe('a unit seen', () => {
  it("counts units that aren't the player's and are in sight", () => {
    const state = missionWhere(unitSeen(), [SQUAD], true);
    const tank = createUnit(state, 'mainTank', 'red', 40.5, 12.5);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual([]);
    // The squad stands at 2.5 and sees 7 tiles far.
    tank.x = tank.hold.x = 8.5;
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });

  it('counts only those it asks for', () => {
    const state = missionWhere(
      unitSeen(({ type }) => type === 'mainTank'),
      [SQUAD],
    );
    createUnit(state, 'rifleInfantry', 'red', 40.5, 12.5);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual([]);
    createUnit(state, 'mainTank', 'red', 42.5, 12.5);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });
});

describe('no flare coming', () => {
  it('is true until a flare is announced, and again once it starts', () => {
    const state = missionWhere(() => false);
    const { startTick } = state.flare as FlareSchedule;
    const announced = startTick - secondsToTicks(VALUES.flares.warning);
    const at = (tick: number) => noFlareComing({ ...state, tick });
    expect([announced - 1, announced, startTick - 1, startTick].map(at)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });
});

describe('no flare under way', () => {
  it('is false from the start of a flare until its end', () => {
    const state = missionWhere(() => false);
    const { startTick, endTick } = state.flare as FlareSchedule;
    const at = (tick: number) => noFlareUnderWay({ ...state, tick });
    expect([startTick - 1, startTick, endTick - 1, endTick].map(at)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });
});

describe('a number of seconds after something', () => {
  it('counts from the tick a goal was done', () => {
    const state = missionWhere(after(2, 'goal'));
    runTicks(state, 10 + 2 * TICK_RATE - 1);
    expect(happenedNow(state)).toEqual([]);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });

  it('counts from the start of the mission, if nothing is named', () => {
    const state = missionWhere(after(1));
    runTicks(state, TICK_RATE - 1);
    expect(happenedNow(state)).toEqual([]);
    runTicks(state, 1);
    expect(happenedNow(state)).toEqual(['it']);
  });

  it('fails for a name that the script does not have, rather than never coming', () => {
    const state = missionWhere(after(1, 'gaol'));
    expect(() => runTicks(state, 1)).toThrow('gaol');
  });
});

describe('one of several things', () => {
  it.each([
    [[false, false], null],
    [[false, true], 1],
    [[true, true], 1],
  ])('happens when any of them does: %j', (values, tick) => {
    const state = missionWhere(any(...values.map((value) => () => value)));
    runTicks(state, 1);
    expect(state.story?.happened['it']).toBe(tick);
  });
});

describe('something that comes at every interval', () => {
  it('is true once each time, from a number of seconds after something else', () => {
    const state = missionWhere(every(3, 1, 'goal'));
    const times: number[] = [];
    for (let i = 0; i < 9 * TICK_RATE; i++) {
      runTicks(state, 1);
      if (every(3, 1, 'goal')(state)) times.push(state.tick);
    }
    const first = 10 + TICK_RATE;
    expect(times).toEqual([first, first + 3 * TICK_RATE, first + 6 * TICK_RATE]);
  });

  it('never is before that has happened', () => {
    const state = missionWhere(every(1, 0, 'end'));
    runTicks(state, 5 * TICK_RATE);
    expect(state.story?.happened['it']).toBeNull();
  });
});
