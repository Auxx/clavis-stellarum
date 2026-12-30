import { COMBAT } from '../../game/scenarios/combat';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createMission } from '../../game/mission';
import { FrameLoop, type FrameScheduler } from './frame-loop';
import { FrameStats } from './frame-stats';

/** A `requestAnimationFrame` whose frames come when the test says so. */
function fakeScheduler() {
  let next = 1;
  const waiting = new Map<number, FrameRequestCallback>();
  const scheduler: FrameScheduler = {
    request: (callback) => {
      waiting.set(next, callback);
      return next++;
    },
    cancel: (handle) => waiting.delete(handle),
  };
  return {
    scheduler,
    waiting,
    frame(timeMs: number) {
      const callbacks = [...waiting.values()];
      waiting.clear();
      callbacks.forEach((callback) => callback(timeMs));
    },
  };
}

describe('FrameLoop', () => {
  function setUp() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const frames: { tick: number; alpha: number }[] = [];
    const fake = fakeScheduler();
    const loop = new FrameLoop(
      state,
      (alpha) => frames.push({ tick: state.tick, alpha }),
      fake.scheduler,
    );
    return { ...fake, loop, state, frames };
  }

  it('runs the ticks that are due, then draws once', () => {
    const { loop, frame, frames } = setUp();
    loop.start();
    expect(frames).toEqual([]);
    frame(1000);
    frame(1025);
    frame(1125);
    expect(frames).toEqual([
      { tick: 0, alpha: 0 },
      { tick: 0, alpha: 0.5 },
      { tick: 2, alpha: 0.5 },
    ]);
  });

  it('applies commands in the next tick, once and in the order they were sent (A-1.31)', () => {
    const { loop, frame, state } = setUp();
    const [unit] = state.units;
    if (!unit) throw new Error('no unit');
    const move = { type: 'move', faction: 'blue', unitIds: [unit.id], y: 40.5 } as const;
    loop.start();
    frame(1000);
    loop.send({ ...move, x: 20.5 });
    loop.send({ ...move, x: 15.5 });
    expect(unit.order).toBeNull();
    // No tick is due yet, so the commands wait.
    frame(1025);
    expect(unit.order).toBeNull();
    frame(1125);
    expect(unit.order).toEqual({ type: 'move', x: 15.5, y: 40.5 });
    unit.order = null;
    frame(1225);
    expect(unit.order).toBeNull();
  });

  it('tells how much real time passed since the last frame', () => {
    const { state, scheduler, frame } = setUp();
    const elapsed: number[] = [];
    const loop = new FrameLoop(state, (_alpha, elapsedMs) => elapsed.push(elapsedMs), scheduler);
    loop.start();
    frame(1000);
    frame(1016);
    frame(5000);
    expect(elapsed).toEqual([0, 16, 3984]);
    // Time while it was stopped doesn't count.
    loop.stop();
    loop.start();
    frame(9000);
    expect(elapsed.at(-1)).toBe(0);
  });

  it('leaves out frames that come too soon, and loses no time by it (AC-APP-004.5)', () => {
    /** The times of the frames drawn in a second of a screen with this many, and its last tick. */
    const second = (rate: number) => {
      const { state, scheduler, frame } = setUp();
      let drawn = 0;
      let elapsed = 0;
      const draw = (_alpha: number, elapsedMs: number) => {
        drawn++;
        elapsed += elapsedMs;
      };
      const loop = new FrameLoop(state, draw, scheduler, undefined, undefined, undefined, 15);
      loop.start();
      for (let i = 0; i <= rate; i++) frame(1000 + (i * 1000) / rate);
      return { drawn: drawn - 1, elapsed: Math.round(elapsed), tick: state.tick };
    };
    expect(second(60)).toMatchObject({ drawn: 60, elapsed: 1000 });
    expect(second(120)).toMatchObject({ drawn: 60, elapsed: 1000 });
    expect(second(90)).toMatchObject({ drawn: 45, elapsed: 1000 });
    expect(second(144)).toMatchObject({ drawn: 48, elapsed: 1000 });
    expect(second(30)).toMatchObject({ drawn: 30, elapsed: 1000 });
    expect(second(120).tick).toBe(second(60).tick);
  });

  it('stops for good, even when stopped while drawing', () => {
    const { loop, frame, waiting, state } = setUp();
    loop.start();
    frame(0);
    loop.stop();
    expect(waiting.size).toBe(0);
    frame(1000);
    expect(state.tick).toBe(0);

    const fake = fakeScheduler();
    const stopping = new FrameLoop(state, () => stopping.stop(), fake.scheduler);
    stopping.start();
    fake.frame(0);
    expect(fake.waiting.size).toBe(0);
  });

  it('reports every tick, also when a frame runs several, so no event is missed', () => {
    const { state } = setUp();
    const fake = fakeScheduler();
    const ticks: number[] = [];
    const loop = new FrameLoop(
      state,
      () => undefined,
      fake.scheduler,
      undefined,
      undefined,
      () => ticks.push(state.tick),
    );
    loop.start();
    fake.frame(0);
    fake.frame(160);
    fake.frame(165);
    expect(ticks).toEqual([1, 2, 3]);
  });

  it('runs no ticks while paused, but goes on drawing (AC-MIS-004.1)', () => {
    const { loop, frame, frames, state } = setUp();
    loop.start();
    frame(1000);
    frame(1075);
    loop.pause();
    frame(2000);
    frame(60_000);
    // Drawn where it stood, halfway to the next tick.
    expect(frames.slice(2)).toEqual([
      { tick: 1, alpha: 0.5 },
      { tick: 1, alpha: 0.5 },
    ]);
    loop.resume();
    // The time it was paused isn't caught up on.
    frame(60_016);
    frame(60_041);
    expect(state.tick).toBe(2);
  });

  it('keeps the commands sent while paused for the first tick after (AC-MIS-004.2)', () => {
    const { loop, frame, state } = setUp();
    const [unit] = state.units;
    if (!unit) throw new Error('no unit');
    loop.start();
    frame(1000);
    loop.pause();
    loop.send({ type: 'move', faction: 'blue', unitIds: [unit.id], x: 20.5, y: 40.5 });
    frame(2000);
    expect(unit.order).toBeNull();
    loop.resume();
    frame(2016);
    expect(unit.order).toBeNull();
    frame(2066);
    expect(unit.order).toEqual({ type: 'move', x: 20.5, y: 40.5 });
  });

  describe('speed (AC-APP-006.8)', () => {
    it('is normal at first, and a change counts from the next frame', () => {
      const { loop, frame, frames, state } = setUp();
      expect(loop.speed).toBe(1);
      loop.start();
      frame(1000);
      frame(1050);
      expect(state.tick).toBe(1);
      loop.speed = 4;
      expect(loop.speed).toBe(4);
      frame(1100);
      expect(state.tick).toBe(5);
      loop.speed = 0.25;
      frame(1200);
      expect(frames.at(-1)).toEqual({ tick: 5, alpha: 0.5 });
    });

    it('can be set before the start and while paused', () => {
      const { loop, frame, state } = setUp();
      loop.speed = 2;
      loop.start();
      frame(1000);
      frame(1050);
      expect(state.tick).toBe(2);
      loop.pause();
      loop.speed = 4;
      frame(1100);
      expect(state.tick).toBe(2);
      loop.resume();
      frame(1150);
      frame(1200);
      expect(state.tick).toBe(6);
    });

    it('leaves the time that a frame reports real', () => {
      const { state, scheduler, frame } = setUp();
      const elapsed: number[] = [];
      const loop = new FrameLoop(state, (_alpha, elapsedMs) => elapsed.push(elapsedMs), scheduler);
      loop.speed = 4;
      loop.start();
      frame(1000);
      frame(1016);
      expect(elapsed).toEqual([0, 16]);
    });

    it('changes nothing in the mission, with the same seed and commands on the same ticks', () => {
      const TICKS = 400;
      /** Fights until tick 400, with frames of 50 ms, and returns the mission. */
      const play = (speed: number) => {
        const state = createMission({ scenario: COMBAT, seed: 7 });
        const start = structuredClone(state);
        const unitIds = state.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
        const fake = fakeScheduler();
        const loop = new FrameLoop(
          state,
          () => undefined,
          fake.scheduler,
          undefined,
          undefined,
          () => {
            // Not on a multiple of 4, so that at 4 it is in the middle of a frame.
            if (state.tick === 21) {
              loop.send({ type: 'move', faction: 'blue', unitIds, x: 20.5, y: 20.5 });
            }
            if (state.tick === 142) loop.send({ type: 'stop', faction: 'blue', unitIds });
          },
        );
        loop.speed = speed;
        loop.start();
        let frames = 0;
        for (; state.tick < TICKS; frames++) fake.frame(frames * 50);
        expect(state.tick).toBe(TICKS);
        return { state, start, frames };
      };
      const normal = play(1);
      const fast = play(4);
      expect(normal.frames).toBe(401);
      expect(fast.frames).toBe(101);
      expect(fast.state).toEqual(normal.state);
      // Something happened that could have differed.
      expect(normal.state.units).not.toEqual(normal.start.units);
    });
  });

  it('does not run twice when started twice', () => {
    const { loop, waiting } = setUp();
    loop.start();
    loop.start();
    expect(waiting.size).toBe(1);
  });

  /** A loop that measures, with a `performance.now` that returns `times` in order. */
  function setUpMeasured(times: number[]) {
    const { state } = setUp();
    const fake = fakeScheduler();
    const stats = new FrameStats();
    const now = vi.fn(() => times.shift() ?? 0);
    const loop = new FrameLoop(state, () => undefined, fake.scheduler, stats, now);
    loop.start();
    return { ...fake, stats, now, state };
  }

  it('times each tick on its own', () => {
    const { stats, frame } = setUpMeasured([101, 103, 104, 110]);
    frame(0);
    frame(100);
    expect(stats.read(110)).toMatchObject({ tickAverageMs: 4, tickWorstMs: 6 });
  });

  it('records each frame, with how far the clock is behind and what it dropped', () => {
    const { stats, frame } = setUpMeasured([]);
    frame(0);
    frame(20);
    expect(stats.read(20)).toMatchObject({ fps: 50, behindMs: 0, droppedMs: 0 });
    // Both are more than the 250 ms that one frame can catch up. 20 ms were waiting
    // already, so 70 and 50 ms are dropped.
    frame(320);
    frame(620);
    expect(stats.read(620)).toMatchObject({ behindMs: 300, droppedMs: 120 });
  });

  it('records the number of units as it is in each frame', () => {
    const { stats, frame, state } = setUpMeasured([]);
    frame(0);
    const atStart = state.units.length;
    expect(stats.read(0).units).toBe(atStart);
    state.units.pop();
    frame(20);
    expect(stats.read(20).units).toBe(atStart - 1);
  });

  it('does not time anything without statistics', () => {
    const { state } = setUp();
    const fake = fakeScheduler();
    const now = vi.fn(() => 0);
    const loop = new FrameLoop(state, () => undefined, fake.scheduler, undefined, now);
    loop.start();
    fake.frame(0);
    fake.frame(100);
    expect(state.tick).toBe(2);
    expect(now).not.toHaveBeenCalled();
  });
});
