import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Resources } from '../../game/economy/resources';

/** The fuel level as the bar shows it: what the buildings produce against what they need. */
export interface FuelLevel {
  production: number;
  need: number;
}

/**
 * The player's substrate and water, and fuel as production against need, always in view
 * (AC-APP-003.3). Warns when the need is higher (AC-ECO-004.1). It only shows what it is
 * given, and taps go through it to the map.
 */
@Component({
  selector: 'app-resource-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl aria-label="Resources">
      <div>
        <dt>Substrate</dt>
        <dd data-testid="resource-substrate">{{ substrate() }}</dd>
      </div>
      <div>
        <dt>Water</dt>
        <dd data-testid="resource-water">{{ water() }}</dd>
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
      background: rgb(0 0 0 / 75%);
      color: #fff;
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
      color: rgb(255 255 255 / 70%);
    }

    dd {
      margin: 0;
    }

    .short dd {
      color: #ff6a4d;
    }

    strong {
      font-weight: 700;
    }
  `,
})
export class ResourceBar {
  readonly resources = input.required<Resources>();
  readonly fuel = input.required<FuelLevel>();

  // Whole numbers only: production falls by a share during a flare.
  protected readonly substrate = computed(() => Math.floor(this.resources().substrate));
  protected readonly water = computed(() => Math.floor(this.resources().water));
  protected readonly production = computed(() => Math.floor(this.fuel().production));
  protected readonly need = computed(() => Math.ceil(this.fuel().need));
  protected readonly short = computed(() => this.fuel().need > this.fuel().production);
}
