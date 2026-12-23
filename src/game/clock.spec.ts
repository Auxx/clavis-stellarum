import { describe, expect, it } from 'vitest';
import { Clock, MAX_TICKS_PER_ADVANCE, secondsToTicks, TICK_RATE } from './clock';

/** A clock that has seen its first frame at `nowMs`, so time counts from there. */
function startedClock(nowMs = 0): Clock {
  const clock = new Clock();
  clock.advance(nowMs);
  return clock;
}

describe('secondsToTicks', () => {
  it('converts mission time to whole ticks', () => {
    expect(TICK_RATE).toBe(20);
    expect(secondsToTicks(1)).toBe(20);
    expect(secondsToTicks(240)).toBe(4800);
    expect(secondsToTicks(0.13)).toBe(3);
  });
});

describe('Clock', () => {
  it('starts counting at the first advance, whatever the time is', () => {
    expect(new Clock().advance(123_456)).toEqual({ ticks: 0, alpha: 0, droppedMs: 0 });
  });

  it('gives one tick after 50 ms', () => {
    expect(startedClock(1000).advance(1050)).toEqual({ ticks: 1, alpha: 0, droppedMs: 0 });
  });

  it('gives two ticks after 125 ms, halfway to the next', () => {
    expect(startedClock().advance(125)).toEqual({ ticks: 2, alpha: 0.5, droppedMs: 0 });
  });

  it('carries the time left over into the next advance', () => {
    const clock = startedClock();
    expect(clock.advance(30)).toEqual({ ticks: 0, alpha: 0.6, droppedMs: 0 });
    expect(clock.advance(60)).toEqual({ ticks: 1, alpha: 0.2, droppedMs: 0 });
  });

  it('keeps to the tick rate at 60 frames per second', () => {
    const clock = startedClock();
    let ticks = 0;
    for (let frame = 1; frame <= 601; frame++) {
      const step = clock.advance((frame * 1000) / 60);
      ticks += step.ticks;
      expect(step.alpha).toBeGreaterThanOrEqual(0);
      expect(step.alpha).toBeLessThan(1);
    }
    expect(ticks).toBe(200);
  });

  it('ignores time that runs backwards', () => {
    const clock = startedClock(100);
    expect(clock.advance(80)).toEqual({ ticks: 0, alpha: 0, droppedMs: 0 });
    expect(clock.advance(150)).toEqual({ ticks: 1, alpha: 0, droppedMs: 0 });
  });

  describe('catching up', () => {
    it('runs as many ticks as the limit and drops only what is over it', () => {
      expect(MAX_TICKS_PER_ADVANCE).toBe(5);
      expect(startedClock().advance(250)).toEqual({ ticks: 5, alpha: 0, droppedMs: 0 });
      expect(startedClock().advance(275)).toEqual({ ticks: 5, alpha: 0, droppedMs: 25 });
    });

    it('drops the rest of a long gap', () => {
      const clock = startedClock();
      expect(clock.advance(2000)).toEqual({ ticks: 5, alpha: 0, droppedMs: 1750 });
      expect(clock.advance(2050)).toEqual({ ticks: 1, alpha: 0, droppedMs: 0 });
    });
  });

  describe('behind real time', () => {
    it('counts from the first advance that drops time', () => {
      const clock = startedClock();
      expect(clock.behindMs).toBe(0);
      clock.advance(300);
      expect(clock.behindMs).toBe(0);
      clock.advance(600);
      expect(clock.behindMs).toBe(300);
    });

    it('passes a second when every frame is a little too slow', () => {
      const clock = startedClock();
      // Just over the limit, where keeping part of a tick would hide some of the drops.
      for (let now = 260; now <= 1560; now += 260) {
        expect(clock.advance(now).droppedMs).toBeGreaterThan(0);
      }
      expect(clock.behindMs).toBe(1300);
    });

    it('returns to 0 after a single long gap', () => {
      const clock = startedClock();
      clock.advance(5000);
      clock.advance(5016);
      expect(clock.behindMs).toBe(0);
    });

    it('starts again from 0 after catching up', () => {
      const clock = startedClock();
      clock.advance(300);
      clock.advance(600);
      clock.advance(616);
      clock.advance(1000);
      expect(clock.behindMs).toBe(0);
      clock.advance(1300);
      expect(clock.behindMs).toBe(300);
    });
  });

  describe('pausing', () => {
    it('runs no ticks while paused and keeps alpha where it was', () => {
      const clock = startedClock();
      clock.advance(75);
      clock.pause();
      expect(clock.paused).toBe(true);
      expect(clock.advance(1000)).toEqual({ ticks: 0, alpha: 0.5, droppedMs: 0 });
      expect(clock.advance(9000)).toEqual({ ticks: 0, alpha: 0.5, droppedMs: 0 });
    });

    it('continues where it stopped, without the time spent paused', () => {
      const clock = startedClock();
      clock.advance(75);
      clock.pause();
      clock.advance(1000);
      clock.resume();
      expect(clock.paused).toBe(false);
      clock.advance(1016);
      expect(clock.advance(1041)).toEqual({ ticks: 1, alpha: 0, droppedMs: 0 });
    });

    it('leaves out the time spent paused when no frame ran, as on a hidden page', () => {
      const clock = startedClock();
      clock.advance(75);
      clock.pause();
      clock.resume();
      expect(clock.advance(60_000)).toEqual({ ticks: 0, alpha: 0.5, droppedMs: 0 });
    });

    it('is not behind while paused', () => {
      const clock = startedClock();
      clock.advance(300);
      clock.advance(600);
      clock.pause();
      expect(clock.behindMs).toBe(0);
      clock.advance(5000);
      expect(clock.behindMs).toBe(0);
    });

    it('loses no time when resumed without being paused', () => {
      const clock = startedClock();
      clock.resume();
      expect(clock.advance(50).ticks).toBe(1);
    });
  });

  describe('speed (AC-APP-006.8)', () => {
    /** Runs frames of `frameMs` up to `untilMs` and returns every step. */
    function run(clock: Clock, frameMs: number, untilMs: number) {
      const steps = [];
      for (let now = frameMs; now <= untilMs; now += frameMs) steps.push(clock.advance(now));
      return steps;
    }
    const ticksOf = (steps: { ticks: number }[]) =>
      steps.reduce((sum, { ticks }) => sum + ticks, 0);

    it('is normal at first', () => {
      expect(new Clock().speed).toBe(1);
    });

    it('gives 80 ticks for a second of real time at 4', () => {
      const clock = startedClock();
      clock.speed = 4;
      expect(ticksOf(run(clock, 20, 1000))).toBe(80);
    });

    it('gives 5 ticks at 0.25, with an alpha that rises evenly between them', () => {
      const clock = startedClock();
      clock.speed = 0.25;
      const steps = run(clock, 25, 1000);
      expect(ticksOf(steps)).toBe(5);
      // A tick takes 200 ms, which is 8 of these frames.
      steps.forEach(({ ticks, alpha }, index) => {
        const frame = index + 1;
        expect(ticks).toBe(frame % 8 === 0 ? 1 : 0);
        expect(alpha).toBeCloseTo((frame % 8) / 8);
      });
    });

    it('counts a change from the next advance, and keeps the time that is pending', () => {
      const clock = startedClock();
      expect(clock.advance(25)).toEqual({ ticks: 0, alpha: 0.5, droppedMs: 0 });
      clock.speed = 4;
      // Neither the pending half tick nor the time before is counted again at the new speed.
      expect(clock.advance(25)).toEqual({ ticks: 0, alpha: 0.5, droppedMs: 0 });
      expect(clock.advance(35)).toEqual({ ticks: 1, alpha: 0.3, droppedMs: 0 });
      clock.speed = 0.25;
      expect(clock.advance(35)).toEqual({ ticks: 0, alpha: 0.3, droppedMs: 0 });
      const { ticks, alpha } = clock.advance(75);
      expect(ticks).toBe(0);
      expect(alpha).toBeCloseTo(0.5);
    });

    it('is kept through a pause, and can be changed during one', () => {
      const clock = startedClock();
      clock.speed = 4;
      clock.pause();
      clock.advance(1000);
      clock.resume();
      expect(clock.speed).toBe(4);
      clock.advance(2000);
      expect(clock.advance(2025).ticks).toBe(2);
      clock.pause();
      clock.speed = 2;
      expect(clock.advance(3000)).toEqual({ ticks: 0, alpha: 0, droppedMs: 0 });
      clock.resume();
      clock.advance(4000);
      expect(clock.advance(4025).ticks).toBe(1);
    });

    it.each([
      { speed: 0.25, limitMs: 1000 },
      { speed: 0.5, limitMs: 500 },
      { speed: 1, limitMs: 250 },
      { speed: 2, limitMs: 125 },
      { speed: 4, limitMs: 62.5 },
    ])(
      'at $speed runs 5 ticks in a frame of $limitMs ms, and drops the rest in real time',
      ({ speed, limitMs }) => {
        const clock = startedClock();
        clock.speed = speed;
        expect(clock.advance(limitMs)).toEqual({ ticks: 5, alpha: 0, droppedMs: 0 });
        expect(clock.behindMs).toBe(0);
        // 40 ms more than the limit, twice.
        expect(clock.advance(2 * limitMs + 40)).toEqual({ ticks: 5, alpha: 0, droppedMs: 40 });
        expect(clock.advance(3 * limitMs + 80)).toEqual({ ticks: 5, alpha: 0, droppedMs: 40 });
        expect(clock.behindMs).toBe(limitMs + 40);
      },
    );
  });
});
