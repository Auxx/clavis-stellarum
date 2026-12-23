import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  type Cost,
  missingFor,
  type ResourceName,
  type Resources,
} from '../../game/economy/resources';

const RESOURCE_ORDER: readonly ResourceName[] = ['substrate', 'water'];

/** What something costs, and which resource is missing for it, if any (AC-ECO-001.3). */
@Component({
  selector: 'app-cost-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span>{{ price() }}</span>
    @if (missing(); as names) {
      &ngsp;<span class="missing">Not enough {{ names }}</span>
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
  readonly cost = input.required<Cost>();
  /** What the player has. */
  readonly resources = input.required<Resources>();

  protected readonly price = computed(() =>
    RESOURCE_ORDER.filter((name) => (this.cost()[name] ?? 0) > 0)
      .map((name) => `${this.cost()[name]} ${name}`)
      .join(', '),
  );

  protected readonly missing = computed(() =>
    missingFor(this.resources(), this.cost()).join(' and '),
  );
}
