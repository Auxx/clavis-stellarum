import { FrameStats } from './frame-stats';

/** Records frames at a steady rate, with nothing behind or dropped. */
function frames(stats: FrameStats, fromMs: number, toMs: number, stepMs: number) {
  for (let now = fromMs; now <= toMs; now += stepMs) stats.recordFrame(now, 0, 0, 0);
}

describe('FrameStats', () => {
  it('reads as zero before anything is recorded', () => {
    expect(new FrameStats().read(5000)).toEqual({
      fps: 0,
      tickAverageMs: 0,
      tickWorstMs: 0,
      behindMs: 0,
      droppedMs: 0,
      units: 0,
    });
  });

  it('averages the frames per second over the last second', () => {
    const stats = new FrameStats();
    frames(stats, 0, 1000, 100);
    frames(stats, 1020, 2000, 20);
    expect(stats.read(2000).fps).toBe(50);
  });

  it('gives the rate from the first frames on, without waiting for a full second', () => {
    const stats = new FrameStats();
    stats.recordFrame(0, 0, 0, 0);
    expect(stats.read(0).fps).toBe(0);
    stats.recordFrame(20, 0, 0, 0);
    expect(stats.read(20).fps).toBe(50);
  });

  it('keeps the right rate when the screen is faster than the buffer holds', () => {
    const stats = new FrameStats();
    frames(stats, 0, 2000, 1);
    expect(stats.read(2000).fps).toBe(1000);
  });

  it('gives the average and the worst tick time over the last second', () => {
    const stats = new FrameStats();
    stats.recordTick(0, 40);
    stats.recordTick(600, 2);
    stats.recordTick(900, 7);
    stats.recordTick(1500, 3);
    expect(stats.read(1500)).toMatchObject({ tickAverageMs: 4, tickWorstMs: 7 });
  });

  it('counts ticks only, however many frames run none', () => {
    const stats = new FrameStats();
    stats.recordTick(0, 4);
    frames(stats, 0, 500, 10);
    expect(stats.read(500)).toMatchObject({ tickAverageMs: 4, tickWorstMs: 4 });
  });

  it('forgets everything older than a second, as after a hidden tab', () => {
    const stats = new FrameStats();
    frames(stats, 0, 1000, 20);
    stats.recordTick(1000, 5);
    expect(stats.read(60_000)).toMatchObject({ fps: 0, tickAverageMs: 0, tickWorstMs: 0 });
    stats.recordFrame(60_000, 0, 59_000, 0);
    expect(stats.read(60_000).fps).toBe(0);
    stats.recordFrame(60_020, 0, 0, 0);
    expect(stats.read(60_020).fps).toBe(50);
  });

  it('shows how long the clock is behind, as of the latest frame', () => {
    const stats = new FrameStats();
    stats.recordFrame(0, 0, 0, 0);
    stats.recordFrame(400, 400, 150, 0);
    expect(stats.read(400).behindMs).toBe(400);
    stats.recordFrame(420, 0, 0, 0);
    expect(stats.read(420).behindMs).toBe(0);
  });

  it('adds up all the time dropped, however long ago', () => {
    const stats = new FrameStats();
    stats.recordFrame(0, 0, 150, 0);
    stats.recordFrame(20, 0, 0, 0);
    stats.recordFrame(5000, 0, 30, 0);
    expect(stats.read(60_000).droppedMs).toBe(180);
  });

  it('gives the number of units of the latest frame', () => {
    const stats = new FrameStats();
    stats.recordFrame(0, 0, 0, 3);
    stats.recordFrame(20, 0, 0, 80);
    expect(stats.read(20).units).toBe(80);
  });
});
