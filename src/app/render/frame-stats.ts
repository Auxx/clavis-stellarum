/** The statistics are over this long before the time they are read at. */
const WINDOW_MS = 1000;

/** A second of frames on screens up to 511 Hz. */
const FRAME_CAPACITY = 512;

/** A second of ticks is 80 at 4 times the speed, plus the few that catch up after a slow frame. */
const TICK_CAPACITY = 128;

/** What the debug overlay shows (AC-APP-004.3). */
export interface FrameStatsReading {
  /** Average frames per second over the last second. */
  fps: number;
  /** Average time one tick of game logic took, over the last second. */
  tickAverageMs: number;
  /** The longest a single tick took, over the last second. */
  tickWorstMs: number;
  /** How long game logic has been behind real time, as of the latest frame. */
  behindMs: number;
  /** All the time the clock has ever dropped. */
  droppedMs: number;
  /** The number of units, as of the latest frame. */
  units: number;
  /** How long the mission took to start, or undefined until it has. */
  startMs: number | undefined;
}

/**
 * Times and values in a ring of fixed size, so that recording allocates nothing.
 * When it is full the oldest entry makes room, and the window gets shorter.
 */
class Ring {
  private readonly times: Float64Array;
  private readonly values: Float64Array;
  private next = 0;
  private count = 0;

  constructor(private readonly capacity: number) {
    this.times = new Float64Array(capacity);
    this.values = new Float64Array(capacity);
  }

  get length(): number {
    return this.count;
  }

  add(timeMs: number, value: number): void {
    this.times[this.next] = timeMs;
    this.values[this.next] = value;
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
  }

  /** The time of an entry, where 0 is the newest and `length - 1` the oldest. */
  time(back: number): number {
    return this.times[this.index(back)] ?? 0;
  }

  /** The value of an entry, counted like `time`. */
  value(back: number): number {
    return this.values[this.index(back)] ?? 0;
  }

  private index(back: number): number {
    return (this.next - 1 - back + this.capacity) % this.capacity;
  }
}

/**
 * Measures how the mission runs. Times are passed in, on the scale of
 * `performance.now()`, and must not run backwards.
 */
export class FrameStats {
  /** Only the times of the frames are used. */
  private readonly frames = new Ring(FRAME_CAPACITY);
  private readonly ticks = new Ring(TICK_CAPACITY);
  private behindMs = 0;
  private droppedMs = 0;
  private units = 0;
  private startMs: number | undefined;

  /** Call once, with the time from opening the mission screen to its first drawing. */
  recordStart(durationMs: number): void {
    this.startMs = durationMs;
  }

  /** Call once per frame, with what the clock reports for it. */
  recordFrame(nowMs: number, behindMs: number, droppedMs: number, units: number): void {
    this.frames.add(nowMs, 0);
    this.behindMs = behindMs;
    this.droppedMs += droppedMs;
    this.units = units;
  }

  /** Call once per tick. */
  recordTick(nowMs: number, durationMs: number): void {
    this.ticks.add(nowMs, durationMs);
  }

  read(nowMs: number): FrameStatsReading {
    let ticks = 0;
    let total = 0;
    let worst = 0;
    while (ticks < this.ticks.length && nowMs - this.ticks.time(ticks) <= WINDOW_MS) {
      const durationMs = this.ticks.value(ticks);
      total += durationMs;
      worst = Math.max(worst, durationMs);
      ticks++;
    }

    return {
      fps: this.framesPerSecond(nowMs),
      tickAverageMs: ticks > 0 ? total / ticks : 0,
      tickWorstMs: worst,
      behindMs: this.behindMs,
      droppedMs: this.droppedMs,
      units: this.units,
      startMs: this.startMs,
    };
  }

  /**
   * Measured up to the newest frame, so that it doesn't depend on when between two
   * frames it is read. When the next frame is late, the rate is what it would be
   * if that frame came now.
   */
  private framesPerSecond(nowMs: number): number {
    if (this.frames.length < 2) return 0;
    const newestMs = this.frames.time(0);
    const rate = this.rateUntil(newestMs);
    return nowMs > newestMs ? Math.min(rate, this.rateUntil(nowMs)) : rate;
  }

  /**
   * Frames per second over the second before `endMs`, as if a frame came then. The
   * time between two frames that is only partly in that second counts for that part,
   * so a hitch shows until all of it is out.
   */
  private rateUntil(endMs: number): number {
    const startMs = endMs - WINDOW_MS;
    let frames = 0;
    let laterMs = endMs;
    for (let back = 0; back < this.frames.length && laterMs > startMs; back++) {
      const timeMs = this.frames.time(back);
      if (timeMs < laterMs) {
        frames += (laterMs - Math.max(timeMs, startMs)) / (laterMs - timeMs);
      }
      laterMs = timeMs;
    }
    const coveredMs = endMs - Math.max(laterMs, startMs);
    return coveredMs > 0 ? (frames * 1000) / coveredMs : 0;
  }
}
