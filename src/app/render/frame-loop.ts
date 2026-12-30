import { Clock } from '../../game/clock';
import type { Command } from '../../game/commands';
import { type MissionState, tick } from '../../game/mission';
import type { FrameStats } from './frame-stats';

/** Asks for the next frame, or takes that back. */
export interface FrameScheduler {
  request(callback: FrameRequestCallback): number;
  cancel(handle: number): void;
}

const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

const NO_COMMANDS: readonly Command[] = [];

/** Runs a mission in real time: in each frame the ticks that are due, then one drawing. */
export class FrameLoop {
  private readonly clock = new Clock();
  private handle: number | undefined;
  private lastMs: number | undefined;
  /** Commands that wait for the next tick. */
  private waiting = NO_COMMANDS;

  constructor(
    private readonly state: MissionState,
    /**
     * Draws a frame, `alpha` of the way from the last tick to the next one, and
     * `elapsedMs` of real time after the frame before.
     */
    private readonly draw: (alpha: number, elapsedMs: number) => void,
    private readonly scheduler: FrameScheduler = browserScheduler,
    /** Where to record how the mission runs. Nothing is timed without it. */
    private readonly stats?: FrameStats,
    private readonly now: () => number = () => performance.now(),
    /**
     * Called after every tick, several times in some frames. The mission holds only the
     * events of the last tick, so this is the place to take them.
     */
    private readonly afterTick?: () => void,
    /**
     * Frames that come sooner than this after the last one are left out, ticks and drawing, so that
     * a phone with a fast screen stays cooler (AC-APP-004.5).
     */
    private readonly leastFrameMs = 0,
  ) {}

  /** How fast the mission runs, where 1 is real time (AC-APP-006.8). */
  get speed(): number {
    return this.clock.speed;
  }

  set speed(speed: number) {
    this.clock.speed = speed;
  }

  start(): void {
    this.handle ??= this.scheduler.request(this.onFrame);
  }

  stop(): void {
    if (this.handle !== undefined) this.scheduler.cancel(this.handle);
    this.handle = undefined;
    this.lastMs = undefined;
  }

  /**
   * Runs no ticks until `resume`. Frames are still drawn. The time until the next one doesn't
   * count, because a page that was hidden gets it only when it is shown again.
   */
  pause(): void {
    this.clock.pause();
    this.lastMs = undefined;
  }

  resume(): void {
    this.clock.resume();
  }

  /** Has the next tick apply a command (A-1.31), after those that wait already. */
  send(command: Command): void {
    this.waiting = [...this.waiting, command];
  }

  private readonly onFrame = (nowMs: number): void => {
    // Requested first, so that `stop` can still cancel it while drawing.
    this.handle = this.scheduler.request(this.onFrame);
    if (this.lastMs !== undefined && nowMs - this.lastMs < this.leastFrameMs) return;
    const elapsedMs = nowMs - (this.lastMs ?? nowMs);
    this.lastMs = nowMs;
    const { ticks, alpha, droppedMs } = this.clock.advance(nowMs);
    for (let i = 0; i < ticks; i++) {
      this.runTick();
      this.afterTick?.();
    }
    this.stats?.recordFrame(nowMs, this.clock.behindMs, droppedMs, this.state.units.length);
    this.draw(alpha, elapsedMs);
  };

  private runTick(): void {
    const commands = this.waiting;
    this.waiting = NO_COMMANDS;
    if (!this.stats) {
      tick(this.state, commands);
      return;
    }
    const startMs = this.now();
    tick(this.state, commands);
    const endMs = this.now();
    this.stats.recordTick(endMs, endMs - startMs);
  }
}
