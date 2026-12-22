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
});
