import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Resources } from '../../game/economy/resources';
import type { FuelLevel } from './hud-state';

/**
 * The player's substrate and water, and fuel as production against need, always in view
 * (AC-APP-003.3). Shows what the pumps add per second (AC-ECO-003.3), and warns when the
 * need for fuel is higher than production (AC-ECO-004.1). It only shows what it is given,
 * and taps go through it to the map.
 */
@Component({
  selector: 'app-resource-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl aria-label="Resources">
      <div>
        <dt>
          <span class="full">Substrate</span>
          <span class="abbreviated" aria-hidden="true">Sub.</span>
        </dt>
        <dd data-testid="resource-substrate">{{ substrate() }}</dd>
      </div>
      <div>
        <dt>Water</dt>
        <dd>
          <span data-testid="resource-water">{{ water() }}</span>
          @if (rate(); as perSecond) {
            <span data-testid="resource-water-rate">
              <span aria-hidden="true">+{{ perSecond }}/s</span>
              <span class="spoken">{{ perSecond }} water per second</span>
            </span>
          }
        </dd>
      </div>
      <div [class.short]="short()">
        <dt>Fuel</dt>
        <dd data-testid="resource-fuel">
          {{ production() }} / {{ need() }}
          @if (short()) {
            <strong data-testid="fuel-warning">Low</strong>
          }
        </dd>
      </div>
    </dl>
  `,
  styles: `
    /* A strip along the top, as high as the space that --hud-top leaves for it, so that
       what hangs from the top goes below it. Placed by hand, because an absolute box
       ignores the interface layer's padding. */
    :host {
      position: absolute;
      top: var(--safe-top);
      left: var(--safe-left);
      right: var(--safe-right);
      height: calc(var(--hud-top) - var(--safe-top));
      display: flex;
      justify-content: center;
      align-items: center;
    }

    /* Light on dark, to stay readable over any terrain. */
    dl {
      display: flex;
      gap: 0.75rem;
      margin: 0;
      padding: 0 0.75rem;
      border-radius: 0 0 4px 4px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font-size: 0.8125rem;
      line-height: 1.75rem;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    div {
      display: flex;
      gap: 0.25rem;
    }

    dt {
      color: rgb(var(--ui-light) / 70%);
    }

    dd {
      display: flex;
      gap: 0.25rem;
      margin: 0;
    }

    .short dd {
      color: #ff6a4d;
    }

    strong {
      font-weight: 700;
    }

    .abbreviated {
      display: none;
    }

    /* Narrow screens have no room for long amounts beside the whole word, so the gaps are
       narrower and the word is short. A screen reader still says it in full. */
    @media (max-width: 30rem) {
      dl {
        gap: 0.5rem;
        padding: 0 0.375rem;
      }

      .abbreviated {
        display: inline;
      }

      /* For screen readers only, like .spoken. */
      .full {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

    /* For screen readers only. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class ResourceBar {
  readonly resources = input.required<Resources>();
  readonly fuel = input.required<FuelLevel>();
  /** The water the pumps add per second, if there is a finished pump (D-25.3). */
  readonly waterRate = input.required<number | undefined>();

  // Whole numbers only: production falls by a share during a flare.
  protected readonly substrate = computed(() => Math.floor(this.resources().substrate));
  protected readonly water = computed(() => Math.floor(this.resources().water));
  // Text, so that a rate of zero still shows.
  protected readonly rate = computed(() => this.waterRate()?.toFixed(1));
  protected readonly production = computed(() => Math.floor(this.fuel().production));
  protected readonly need = computed(() => Math.ceil(this.fuel().need));
  protected readonly short = computed(() => this.fuel().need > this.fuel().production);
}
