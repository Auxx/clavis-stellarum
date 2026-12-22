import { Clock } from '../../game/clock';
import { type MissionState, tick } from '../../game/mission';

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
    const { ticks, alpha } = this.clock.advance(nowMs);
    for (let i = 0; i < ticks; i++) {
      tick(this.state);
    }
    this.draw(alpha, elapsedMs);
  };
}
