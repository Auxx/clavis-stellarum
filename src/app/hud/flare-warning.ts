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
    <!-- Always there, because a screen reader only announces what is added to it. -->
    <div aria-live="polite" aria-label="Flares">
      @switch (status().phase) {
        @case ('coming') {
          <p data-testid="flare-warning">Flare in {{ seconds() }} s</p>
        }
        @case ('under way') {
          <p data-testid="flare-warning" class="under-way">
            Flare under way: fuel production cut, {{ seconds() }} s left
          </p>
        }
      }
    </div>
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
      padding: 0 0.75rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #ffd24d;
      font-size: 0.8125rem;
      line-height: 1.75rem;
      font-variant-numeric: tabular-nums;
    }

    .under-way {
      color: #ff6a4d;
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
