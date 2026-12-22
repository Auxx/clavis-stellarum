/** The statistics are over this long before the time they are read at. */
const WINDOW_MS = 1000;

/** A second of frames on screens up to 511 Hz. */
const FRAME_CAPACITY = 512;

/** A second of ticks is 20, plus the few that catch up after a slow frame. */
const TICK_CAPACITY = 64;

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

  add(timeMs: number, value: number): void {
    this.times[this.next] = timeMs;
    this.values[this.next] = value;
    this.next = (this.next + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);
  }

  /** Calls `visit` for each entry of the window that ends at `nowMs`, newest first. */
  forEachRecent(nowMs: number, visit: (timeMs: number, value: number) => void): void {
    for (let back = 1; back <= this.count; back++) {
      const at = (this.next - back + this.capacity) % this.capacity;
      const timeMs = this.times[at] ?? 0;
      if (nowMs - timeMs > WINDOW_MS) return;
      visit(timeMs, this.values[at] ?? 0);
    }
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
    let frames = 0;
    let newest = 0;
    let oldest = 0;
    this.frames.forEachRecent(nowMs, (timeMs) => {
      if (frames === 0) newest = timeMs;
      oldest = timeMs;
      frames++;
    });

    let ticks = 0;
    let total = 0;
    let worst = 0;
    this.ticks.forEachRecent(nowMs, (_, durationMs) => {
      ticks++;
      total += durationMs;
      worst = Math.max(worst, durationMs);
    });

    return {
      // Counted between the first and last frame, so that it is right from the start.
      fps: newest > oldest ? ((frames - 1) * 1000) / (newest - oldest) : 0,
      tickAverageMs: ticks > 0 ? total / ticks : 0,
      tickWorstMs: worst,
      behindMs: this.behindMs,
      droppedMs: this.droppedMs,
      units: this.units,
    };
  }
}
