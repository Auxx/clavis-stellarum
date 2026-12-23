import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { FlareStatus } from '../../game/economy/flares';

/**
 * Warns of a flare with a countdown, and says so while it lasts (AC-ECO-005.2). It only
 * shows what it is given, and taps go through it to the map.
 */
@Component({
  selector: 'app-flare-warning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Always there, because a screen reader only announces what is added to it. Without
         the seconds, which it would read out one by one. -->
    <div class="announcement" aria-live="polite">
      @switch (status().phase) {
        @case ('coming') {
          A flare is coming
        }
        @case ('under way') {
          A flare is under way and cuts fuel production
        }
      }
    </div>
    @switch (status().phase) {
      @case ('coming') {
        <p data-testid="flare-warning">Flare in {{ seconds() }} s</p>
      }
      @case ('under way') {
        <p data-testid="flare-warning" class="under-way">Flare now, {{ seconds() }} s left</p>
      }
    }
  `,
  styles: `
    /* Below the resource bar, in the middle. Placed by hand, because an absolute box
       ignores the interface layer's padding. */
    :host {
      position: absolute;
      top: var(--hud-top);
      left: var(--safe-left);
      right: var(--safe-right);
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    p {
      margin: 0.25rem 0 0;
      padding: 0.25rem 0.75rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #ffd24d;
      font-size: 0.8125rem;
      line-height: 1.25rem;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }

    /* The panels on both sides leave no room at the top, so it goes in the corner beside
       the action bar and below the alerts, on two lines. */
    @media (max-width: 56rem) {
      :host {
        top: auto;
        left: auto;
        right: calc(var(--safe-right) + 0.5rem);
        bottom: calc(var(--safe-bottom) + 0.5rem);
      }

      p {
        max-width: 4.25rem;
        margin: 0;
        padding: 0.125rem 0.5rem;
      }
    }

    .under-way {
      color: #ff6a4d;
    }

    /* For screen readers only. */
    .announcement {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class FlareWarning {
  readonly status = input.required<FlareStatus>();

  protected seconds(): number {
    const status = this.status();
    return status.phase === 'none' ? 0 : status.seconds;
  }
}
