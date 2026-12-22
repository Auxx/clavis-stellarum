import { Clock } from '../../game/clock';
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

/** Runs a mission in real time: in each frame the ticks that are due, then one drawing. */
export class FrameLoop {
  private readonly clock = new Clock();
  private handle: number | undefined;
  private lastMs: number | undefined;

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
  ) {}

  start(): void {
    this.handle ??= this.scheduler.request(this.onFrame);
  }

  stop(): void {
    if (this.handle !== undefined) this.scheduler.cancel(this.handle);
    this.handle = undefined;
    this.lastMs = undefined;
  }

  private readonly onFrame = (nowMs: number): void => {
    // Requested first, so that `stop` can still cancel it while drawing.
    this.handle = this.scheduler.request(this.onFrame);
    const elapsedMs = nowMs - (this.lastMs ?? nowMs);
    this.lastMs = nowMs;
    const { ticks, alpha, droppedMs } = this.clock.advance(nowMs);
    for (let i = 0; i < ticks; i++) {
      this.runTick();
    }
    // The mission state has no units until plan #10.
    this.stats?.recordFrame(nowMs, this.clock.behindMs, droppedMs, 0);
    this.draw(alpha, elapsedMs);
  };

  private runTick(): void {
    if (!this.stats) {
      tick(this.state);
      return;
    }
    const startMs = this.now();
    tick(this.state);
    const endMs = this.now();
    this.stats.recordTick(endMs, endMs - startMs);
  }
}
