import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  InjectionToken,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import type { FrameStats, FrameStatsReading } from '../render/frame-stats';

/** Whether the address has `?debug`, with or without a value. It also works on a phone. */
export const DEBUG_MODE = new InjectionToken<boolean>('DEBUG_MODE', {
  providedIn: 'root',
  factory: () => new URLSearchParams(window.location.search).has('debug'),
});

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/**
 * The hidden performance readout (AC-APP-004.3). Each number is alone in an
 * element with its own `data-testid`, so that tests can read it.
 */
@Component({
  selector: 'app-debug-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (reading(); as now) {
      <dl>
        <dt>Frame rate</dt>
        <dd>
          <span data-testid="debug-fps">{{ now.fps.toFixed(1) }}</span> fps
        </dd>
        <dt>Tick average</dt>
        <dd>
          <span data-testid="debug-tick-average">{{ now.tickAverageMs.toFixed(2) }}</span> ms
        </dd>
        <dt>Tick worst</dt>
        <dd>
          <span data-testid="debug-tick-worst">{{ now.tickWorstMs.toFixed(2) }}</span> ms
        </dd>
        <dt>Time behind</dt>
        <dd>
          <span data-testid="debug-behind">{{ now.behindMs.toFixed(0) }}</span> ms
        </dd>
        <dt>Time dropped</dt>
        <dd>
          <span data-testid="debug-dropped">{{ now.droppedMs.toFixed(0) }}</span> ms
        </dd>
        <dt>Units</dt>
        <dd>
          <span data-testid="debug-units">{{ now.units }}</span>
        </dd>
        <dt>Start</dt>
        <dd>
          <span data-testid="debug-start">{{ now.startMs?.toFixed(0) ?? '-' }}</span> ms
        </dd>
      </dl>
    }
  `,
  styles: `
    /* In the upper right corner. Stays in the flow, so the interface layer's safe area
       padding applies, which keeps it below the resource bar too. */
    :host {
      display: block;
      width: fit-content;
      margin-left: auto;
    }

    /* Light on dark, to stay readable over any terrain. */
    dl {
      display: grid;
      grid-template-columns: auto auto;
      column-gap: 0.75rem;
      margin: 0.5rem;
      padding: 0.25rem 0.5rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
    }

    dd {
      margin: 0;
      text-align: right;
    }

    /* The panels on the left take most of a narrow phone. */
    @media (max-width: 25rem) {
      dl {
        column-gap: 0.375rem;
        margin: 0.25rem;
        padding: 0.125rem 0.375rem;
        font-size: 0.6875rem;
      }
    }
  `,
})
export class DebugOverlay implements OnInit {
  readonly stats = input.required<FrameStats>();
  protected readonly reading = signal<FrameStatsReading | undefined>(undefined);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const update = () => this.reading.set(this.stats().read(performance.now()));
    update();
    const timer = setInterval(update, UPDATE_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
}
