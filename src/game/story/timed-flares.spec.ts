import { describe, expect, it } from 'vitest';
import type { Building } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { flareStatus, isFlareOn } from '../economy/flares';
import { createMission, type MissionState, tick } from '../mission';
import { SCENARIOS } from '../scenarios/scenario';
import { missionWithScript } from '../testing/story';
import { VALUES } from '../values';
import { timedFlares } from './timed-flares';
import { after } from './triggers';

/** The missions whose flares come by time: what they count from, and the goal that ends them. */
const MISSIONS = [
  { name: 'hotEdge', since: 'barracksAndFactoryBuilt', until: 'siteReached', told: [40, 130, 220] },
  {
    name: 'hotEdgeHarder',
    since: 'barracksAndFactoryBuilt',
    until: 'siteReached',
    told: [40, 130, 220],
  },
  { name: 'darkEdge', since: 'firstCampStands', until: 'outpostDestroyed', told: [180, 420] },
  { name: 'darkEdgeHarder', since: 'firstCampStands', until: 'outpostDestroyed', told: [180, 420] },
  { name: 'collateral', since: 'campDeployed', until: 'towerHeld', told: [300, 540] },
];
type Mission = (typeof MISSIONS)[number];

/** Something has just happened in the story, without everything that leads to it. */
function happen({ story, tick: now }: MissionState, name: string): void {
  if (story?.happened[name] === undefined) throw new Error(`no goal or trigger "${name}"`);
  story.happened[name] = now;
}

/** A mission in the tick from which its flares are counted. Nothing of the player's can be lost. */
function setUp({ name, since }: Mission): MissionState {
  const scenario = Object.values(SCENARIOS).find((one) => one.name === name);
  if (!scenario) throw new Error(`no scenario "${name}"`);
  const state = createMission({ scenario, seed: 1 });
  tick(state);
  for (const unit of state.units) if (unit.faction === 'blue') unit.health = 1e9;
  happen(state, since);
  return state;
}

/** Gives the player a radar with the fuel for it, away from everything, and returns the radar. */
function addRadar(state: MissionState): Building {
  const added = (['fuelPlant', 'radar'] as const).map((type): Building => ({
    id: state.nextId++,
    type,
    faction: 'blue',
    x: 1,
    y: 1,
    health: 1e9,
    builtTicks: 0,
    finished: true,
    nextShotTick: 0,
    nextAlertTick: 0,
  }));
  state.buildings.push(...added);
  return added[1] as Building;
}

/** Runs the mission, and gives the ticks in which the player is told of a flare, and it starts. */
function watch(state: MissionState, seconds: number, each: () => void = () => undefined) {
  const from = state.tick;
  const told: number[] = [];
  const started: number[] = [];
  for (let i = 0; i < secondsToTicks(seconds); i++) {
    const before = flareStatus(state).phase;
    const burning = isFlareOn(state);
    tick(state);
    each();
    if (before !== 'coming' && flareStatus(state).phase === 'coming') told.push(state.tick - from);
    if (!burning && isFlareOn(state)) started.push(state.tick - from);
  }
  return { told, started };
}

describe.each(MISSIONS)('the flares that come by time in $name', (mission) => {
  const { told, until } = mission;
  const first = told[0] as number;
  const last = told.at(-1) as number;

  it('are told 20 seconds before they start without a radar', () => {
    const state = setUp(mission);
    const seen = watch(state, last + 60);
    expect(seen.told).toEqual(told.map(secondsToTicks));
    expect(seen.started).toEqual(told.map((at) => secondsToTicks(at + 20)));
    expect(state.flaresBegun).toBe(told.length);
  });

  it.each([
    ['long before', -secondsToTicks(10)],
    ['a tick before', -1],
  ])('do not come when the goal is done %s they are told', (_, ticks) => {
    const state = setUp(mission);
    const from = state.tick;
    const seen = watch(state, last + 60, () => {
      if (state.tick - from === secondsToTicks(first) + ticks) happen(state, until);
    });
    expect(seen).toEqual({ told: [], started: [] });
  });

  it('come all the same when the goal is done after they were told', () => {
    const state = setUp(mission);
    const from = state.tick;
    const seen = watch(state, last + 60, () => {
      if (state.tick - from === secondsToTicks(first)) happen(state, until);
    });
    expect(seen.told).toEqual([secondsToTicks(first)]);
    expect(seen.started).toEqual([secondsToTicks(first + VALUES.flares.warning)]);
  });

  it('are told 40 seconds before they start with a radar, and start when they do without (AC-RAD-004.1, 004.2)', () => {
    const state = setUp(mission);
    addRadar(state);
    const seen = watch(state, last + 60);
    expect(seen.told).toEqual(told.map((at) => secondsToTicks(at - 20)));
    expect(seen.started).toEqual(told.map((at) => secondsToTicks(at + 20)));
  });

  it('are called by the script in the tick in which they are told', () => {
    const state = setUp(mission);
    addRadar(state);
    const from = state.tick;
    const called: number[] = [];
    const seen = watch(state, last + 60, () => {
      if (state.events.some((event) => event.type === 'happened' && event.name === 'flareCalled')) {
        called.push(state.tick - from);
      }
    });
    expect(called).toEqual(seen.told);
    // What people say about the first one comes with it (AC-RAD-004.4). Nobody does in Collateral.
    const announced = state.story?.happened['firstFlareAnnounced'];
    if (mission.name !== 'collateral') expect(announced).toBe(from + (seen.told[0] as number));
  });

  it('are told at once by a radar that starts to work 30 seconds before (AC-RAD-004.3)', () => {
    const state = setUp(mission);
    const from = state.tick;
    const seen = watch(state, first + 40, () => {
      if (state.tick - from === secondsToTicks(first - 10) - 1) addRadar(state);
    });
    expect(seen.told).toEqual([secondsToTicks(first - 10)]);
    expect(seen.started).toEqual([secondsToTicks(first + 20)]);
  });

  it('stay told when the radar is lost (AC-RAD-004.3)', () => {
    const state = setUp(mission);
    const radar = addRadar(state);
    const from = state.tick;
    const phases = new Set<string>();
    const seen = watch(state, first + 19, () => {
      const at = state.tick - from;
      if (at === secondsToTicks(first - 15)) {
        state.buildings = state.buildings.filter((one) => one !== radar);
      }
      if (at >= secondsToTicks(first - 20)) phases.add(flareStatus(state).phase);
    });
    expect(seen.told).toEqual([secondsToTicks(first - 20)]);
    expect([...phases]).toEqual(['coming']);
  });
});

describe('timedFlares', () => {
  /** The first flare is told after 30 seconds, and the goal is done in a tick after so many. */
  const withGoalAfter = (seconds: number) => {
    const state = missionWithScript({
      goals: [[{ id: 'goal', done: after(seconds) }]],
      triggers: [
        { name: 'start', when: () => true },
        ...timedFlares({ since: 'start', first: 30, interval: 100, until: 'goal' }),
      ],
    });
    state.randomFlares = false;
    state.flare = null;
    tick(state);
    return state;
  };
  const inTicks = (ticks: number) => ticks / secondsToTicks(1);

  it('drops one whose goal is done in the very tick in which it would be told', () => {
    // Counted from tick 1, so it would be told in the tick after 30 seconds.
    const due = secondsToTicks(30) + 1;
    expect(watch(withGoalAfter(inTicks(due)), 60)).toEqual({ told: [], started: [] });
    expect(watch(withGoalAfter(inTicks(due + 1)), 60).told).toEqual([due - 1]);
  });

  it('refuses a first flare that comes too early to be planned for a radar', () => {
    expect(() => timedFlares({ since: 'start', first: 19, interval: 100, until: 'goal' })).toThrow(
      /too early/,
    );
  });

  it('refuses flares that would be planned before the last one is over', () => {
    const every = (interval: number) => () =>
      timedFlares({ since: 'start', first: 30, interval, until: 'goal' });
    // 40 seconds ahead, and 30 long.
    expect(every(69)).toThrow(/too close/);
    expect(every(70)).not.toThrow();
  });

  describe('of great ones (AC-ECO-007.2)', () => {
    const great = (interval: number) =>
      timedFlares({ since: 'start', first: 30, interval, until: 'goal', strength: 'great' });

    it.each([false, true])(
      'tells of each 60 seconds before it starts, with a radar: %s',
      (radar) => {
        const state = missionWithScript({
          goals: [[{ id: 'goal', done: after(1000) }]],
          triggers: [{ name: 'start', when: () => true }, ...great(300)],
        });
        state.randomFlares = false;
        state.flare = null;
        tick(state);
        if (radar) addRadar(state);
        const strengths = new Set<string | undefined>();
        const seen = watch(state, 400, () => {
          if (isFlareOn(state)) strengths.add(state.flare?.strength);
        });
        expect(seen.told).toEqual([30, 330].map(secondsToTicks));
        expect(seen.started).toEqual([90, 390].map(secondsToTicks));
        expect([...strengths]).toEqual(['great']);
      },
    );

    it('counts down to the next one all the time between two, and not after the goal (AC-ECO-007.3)', () => {
      const run = (stop: number) => {
        const state = missionWithScript({
          goals: [[{ id: 'goal', done: after(1000) }]],
          triggers: [
            { name: 'start', when: () => true },
            { name: 'stop', when: after(stop) },
            ...timedFlares({
              since: 'start',
              first: 30,
              interval: 300,
              until: 'stop',
              strength: 'great',
            }),
          ],
        });
        state.randomFlares = false;
        state.flare = null;
        tick(state);
        const seen: string[] = [];
        watch(state, 400, () => {
          const { phase } = flareStatus(state);
          if (seen.at(-1) !== phase) seen.push(phase);
          if (phase === 'later') {
            const { startTick = 0 } = state.flare ?? {};
            // 390 seconds after the start.
            expect(startTick).toBe(1 + secondsToTicks(390));
          }
        });
        return seen;
      };
      expect(run(1000)).toEqual(['none', 'coming', 'under way', 'later', 'coming', 'under way']);
      // Done during the first one, and between the two.
      expect(run(100)).toEqual(['none', 'coming', 'under way', 'none']);
      expect(run(200)).toEqual(['none', 'coming', 'under way', 'later', 'none']);
    });

    it('can be told at once, and refuses those that would be planned before the last one is over', () => {
      expect(() =>
        timedFlares({ since: 'start', first: 0, interval: 300, until: 'goal', strength: 'great' }),
      ).not.toThrow();
      // 60 seconds ahead, and 75 long.
      expect(() => great(134)).toThrow(/too close/);
      expect(() => great(135)).not.toThrow();
    });
  });
});
