import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Cost, missingFor, type Resources } from '../../game/economy/resources';
import { Texts } from '../i18n/texts';

/** What something costs, and which resource is missing for it, if any (AC-ECO-001.3). */
@Component({
  selector: 'app-cost-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span>{{ price() }}</span>
    @if (missing(); as text) {
      &ngsp;<span class="missing">{{ text }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    span {
      display: block;
      font-size: 0.75rem;
    }

    .missing {
      color: #ff9c86;
    }
  `,
})
export class CostLabel {
  protected readonly texts = inject(Texts);
  readonly cost = input.required<Cost>();
  /** What the player has. */
  readonly resources = input.required<Resources>();

  protected readonly price = computed(() => {
    const { substrate = 0, water = 0 } = this.cost();
    const values = {
      substrate: this.texts.number(substrate),
      water: this.texts.number(water),
    };
    if (substrate > 0 && water > 0) return this.texts.text('hud.cost.both', values);
    if (substrate > 0) return this.texts.text('hud.cost.substrate', values);
    return water > 0 ? this.texts.text('hud.cost.water', values) : '';
  });

  /** Says which resources there isn't enough of, or nothing if there is enough of both. */
  protected readonly missing = computed(() => {
    const names = missingFor(this.resources(), this.cost());
    if (names.length === 0) return '';
    if (names.length > 1) return this.texts.text('hud.cost.missingBoth');
    return this.texts.text(
      names[0] === 'water' ? 'hud.cost.missingWater' : 'hud.cost.missingSubstrate',
    );
  });
}
