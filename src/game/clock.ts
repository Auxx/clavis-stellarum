/** Ticks of game logic per second of mission time (A-1.10). */
export const TICK_RATE = 20;

/** The most ticks one `advance` asks for. Time beyond that is dropped (A-1.10). */
export const MAX_TICKS_PER_ADVANCE = 5;

const TICK_MS = 1000 / TICK_RATE;
const MAX_PENDING_MS = MAX_TICKS_PER_ADVANCE * TICK_MS;

/** Turns seconds of mission time, as in `VALUES`, into the nearest number of ticks. */
export function secondsToTicks(seconds: number): number {
  return Math.round(seconds * TICK_RATE);
}

/** What to do for one frame. */
export interface ClockStep {
  /** How many ticks to run now. */
  ticks: number;
  /** How far the frame is from the last tick to the next one, in [0, 1). */
  alpha: number;
  /** Real time given up because it was more than the tick limit allows. */
  droppedMs: number;
}

/**
 * Turns real time into ticks. The caller passes the time in, so game logic
 * never reads it (A-1.32). The clock is not part of the mission state.
 */
export class Clock {
  /**
   * How many seconds of mission time pass in a second of real time (AC-APP-006.8). A change
   * counts for the time from the last `advance` on.
   */
  speed = 1;
  /** The time of the last `advance`, or undefined if time counts from the next one. */
  private lastMs: number | undefined;
  /** Mission time that has passed but is not in a tick yet. */
  private pendingMs = 0;
  /** The time of the first of an unbroken run of advances that dropped time. */
  private behindSinceMs: number | undefined;
  private isPaused = false;

  get paused(): boolean {
    return this.isPaused;
  }

  /**
   * How long game logic has been behind real time (AC-APP-004.2): from the first
   * `advance` that dropped time to the latest one, or 0 if that dropped none.
   */
  get behindMs(): number {
    if (this.lastMs === undefined || this.behindSinceMs === undefined) return 0;
    return this.lastMs - this.behindSinceMs;
  }

  /** Call once per frame, with a time that doesn't run backwards. */
  advance(nowMs: number): ClockStep {
    if (this.isPaused) {
      return { ticks: 0, alpha: this.pendingMs / TICK_MS, droppedMs: 0 };
    }

    const now = Math.max(nowMs, this.lastMs ?? nowMs);
    this.pendingMs += (now - (this.lastMs ?? now)) * this.speed;
    this.lastMs = now;

    // Drop everything over the limit, not only whole ticks. Otherwise frames that
    // are all slightly too slow would now and then seem to have caught up.
    const overMs = Math.max(0, this.pendingMs - MAX_PENDING_MS);
    const droppedMs = overMs / this.speed;
    if (overMs > 0) {
      this.pendingMs = MAX_PENDING_MS;
      this.behindSinceMs ??= now;
    } else {
      this.behindSinceMs = undefined;
    }

    let ticks = 0;
    while (this.pendingMs >= TICK_MS) {
      this.pendingMs -= TICK_MS;
      ticks++;
    }

    return { ticks, alpha: this.pendingMs / TICK_MS, droppedMs };
  }

  pause(): void {
    this.isPaused = true;
    this.behindSinceMs = undefined;
    // Time starts counting again at the first advance after resuming, because a
    // hidden page gets no frames while it is paused.
    this.lastMs = undefined;
  }

  resume(): void {
    this.isPaused = false;
  }
}
