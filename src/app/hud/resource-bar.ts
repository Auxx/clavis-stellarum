import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Resources } from '../../game/economy/resources';
import type { FuelLevel } from './hud-state';
import { Texts } from '../i18n/texts';

/**
 * The player's substrate and water, and fuel as production against need, always in view
 * (AC-APP-003.3). Shows what the pumps add per second (AC-ECO-003.3), and warns when the
 * need for fuel is higher than production (AC-ECO-004.1). It only shows what it is given,
 * and keeps taps from the map under it.
 */
@Component({
  selector: 'app-resource-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <div class="bar">
      <dl [attr.aria-label]="texts.text('hud.resources.label')">
        <div>
          <dt>
            <span class="full">{{ texts.text('hud.resources.substrate') }}</span>
            <span class="abbreviated" aria-hidden="true">{{
              texts.text('hud.resources.substrateShort')
            }}</span>
          </dt>
          <dd data-testid="resource-substrate">{{ texts.number(substrate()) }}</dd>
        </div>
        <div>
          <dt>{{ texts.text('hud.resources.water') }}</dt>
          <dd>
            <span data-testid="resource-water">{{ texts.number(water()) }}</span>
            @if (rate(); as perSecond) {
              <span data-testid="resource-water-rate">
                <span aria-hidden="true">{{
                  texts.text('hud.resources.waterRate', { rate: perSecond })
                }}</span>
                <span class="spoken">{{
                  texts.text('hud.resources.waterPerSecond', { rate: perSecond })
                }}</span>
              </span>
            }
          </dd>
        </div>
        <div [class.short]="short()">
          <dt>{{ texts.text('hud.resources.fuel') }}</dt>
          <dd data-testid="resource-fuel">
            {{ texts.number(production()) }} / {{ texts.number(need()) }}
            @if (short()) {
              <strong data-testid="fuel-warning">{{ texts.text('hud.resources.low') }}</strong>
            }
          </dd>
        </div>
      </dl>
    </div>
  `,
  styles: `
    /* Along the whole top, the notch included. Placed by hand, because an absolute box ignores
       the interface layer's padding. */
    :host {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: var(--bar-height);
    }

    /* The shadow falls on the map, but not on what hangs from the bar. It is that of the goals
       under the bar too, where they are a part of it (AC-STO-003.7). */
    :host::before {
      content: '';
      position: absolute;
      z-index: var(--layer-shadow);
      inset: 0 0 auto;
      height: var(--hud-top);
      box-shadow: var(--ui-shadow);
    }

    .bar {
      position: absolute;
      z-index: var(--layer-bar);
      inset: 0;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
      background: var(--ui-bar);
      color: var(--ui-text);
      pointer-events: auto;
    }

    dl {
      display: flex;
      gap: 1.25rem;
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.75rem;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    dl > div {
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
        font-size: 0.8125rem;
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
  protected readonly texts = inject(Texts);
  readonly resources = input.required<Resources>();
  readonly fuel = input.required<FuelLevel>();
  /** The water the pumps add per second, if there is a finished pump (D-25.3). */
  readonly waterRate = input.required<number | undefined>();

  // Whole numbers only: production falls by a share during a flare.
  protected readonly substrate = computed(() => Math.floor(this.resources().substrate));
  protected readonly water = computed(() => Math.floor(this.resources().water));
  // Text, so that a rate of zero still shows.
  protected readonly rate = computed(() => {
    const rate = this.waterRate();
    return rate === undefined ? undefined : this.texts.number(rate, 1);
  });
  protected readonly production = computed(() => Math.floor(this.fuel().production));
  protected readonly need = computed(() => Math.ceil(this.fuel().need));
  protected readonly short = computed(() => this.fuel().need > this.fuel().production);
}
