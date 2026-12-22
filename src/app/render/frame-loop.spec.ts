import { loadMap } from '../../game/map/load-map';
import { TEST_MAP } from '../../game/map/test-map';
import { createMission } from '../../game/mission';
import { FrameLoop, type FrameScheduler } from './frame-loop';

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
    const state = createMission({ map: loadMap(TEST_MAP, 1), seed: 1 });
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

  it('does not run twice when started twice', () => {
    const { loop, waiting } = setUp();
    loop.start();
    loop.start();
    expect(waiting.size).toBe(1);
  });
});
