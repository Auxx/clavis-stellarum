import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { missingFor, type Resources } from '../../game/economy/resources';
import { type UnitType, VALUES } from '../../game/values';
import { Texts } from '../i18n/texts';
import { nameInSentenceKey, nameKey } from './names';
import { CostLabel } from './cost-label';
import type { Production } from './hud-state';

/** A queued unit that the player took out of the queue. */
export interface Unmake {
  index: number;
  unitType: UnitType;
}

/**
 * What the selected barracks or vehicle factory can make (AC-BLD-003.1), its queue with the
 * progress of the first unit (AC-BLD-003.4), and a button to set its gathering point
 * (AC-BLD-003.5). It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-production-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CostLabel],
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (production(); as now) {
      <div class="corner">
        <section
          animate.enter="slide-in"
          animate.leave="slide-out"
          [attr.aria-label]="texts.text(nameKey(now.type))"
        >
          <h2>{{ texts.text(nameKey(now.type)) }}</h2>
          <button
            type="button"
            class="button point"
            data-testid="rally-start"
            [attr.aria-pressed]="now.settingPoint"
            (click)="setPoint.emit()"
          >
            {{
              texts.text(
                now.settingPoint ? 'hud.production.pickPlace' : 'hud.production.gatheringPoint'
              )
            }}
          </button>
          <!-- While it waits for a place, the map is what the player needs to reach. -->
          @if (!now.settingPoint) {
            <ul [attr.aria-label]="texts.text('hud.production.units')">
              @for (item of items(); track item.type) {
                <li>
                  <button
                    type="button"
                    class="button option"
                    [attr.data-testid]="'make-' + item.type"
                    [disabled]="item.disabled"
                    (click)="make.emit(item.type)"
                  >
                    <span class="name">{{ texts.text(nameKey(item.type)) }}</span>
                    <app-cost-label [cost]="item.cost" [resources]="resources()" />
                  </button>
                </li>
              }
            </ul>
            @if (now.queue.length > 0) {
              <ol class="queue" [attr.aria-label]="texts.text('hud.production.queue')">
                @for (type of now.queue; track $index) {
                  <li>
                    <!-- Behind the first one, which fills up. -->
                    @if ($first) {
                      <progress
                        max="100"
                        [value]="now.percent"
                        [attr.aria-label]="
                          texts.text('hud.production.progress', { name: texts.text(nameKey(type)) })
                        "
                      ></progress>
                    }
                    <button
                      type="button"
                      class="button"
                      [attr.data-testid]="'queued-' + $index"
                      [attr.aria-label]="
                        texts.text('hud.production.remove', {
                          name: texts.text(nameInSentenceKey(type)),
                        })
                      "
                      (click)="unmake.emit({ index: $index, unitType: type })"
                    >
                      {{ texts.text(nameKey(type)) }} <span aria-hidden="true">×</span>
                    </button>
                  </li>
                }
              </ol>
            }
            @if (full()) {
              <p class="full">{{ texts.text('hud.production.full') }}</p>
            }
          }
        </section>
      </div>
    }
  `,
  styleUrl: './panel.css',
  styles: `
    /* The queue is last, so that a queue that grows moves no button from under the finger
       that is filling it. */
    .full {
      margin: 0;
    }

    .queue {
      margin-top: 0.75rem;
    }

    .queue li {
      position: relative;
      border-radius: 6px;
      background: var(--ui-button);
    }

    progress {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      background: none;
    }

    progress::-webkit-progress-bar {
      background: none;
    }

    progress::-webkit-progress-value {
      background: var(--ui-accent);
    }

    progress::-moz-progress-bar {
      background: var(--ui-accent);
    }

    /* Lower than other buttons, to keep a full queue short (D-35.11). */
    .queue button {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      min-height: 36px;
      background: none;
    }

    /* Takes the presses in the gap between two, half of it each. */
    .queue button::after {
      content: '';
      position: absolute;
      inset: -0.125rem 0;
    }
  `,
})
export class ProductionPanel {
  /** The selected production building, if there is one. */
  readonly production = input.required<Production | undefined>();
  readonly resources = input.required<Resources>();
  readonly make = output<UnitType>();
  readonly unmake = output<Unmake>();
  /** The gathering point button was pressed. */
  readonly setPoint = output();

  protected readonly texts = inject(Texts);
  protected readonly nameKey = nameKey;
  protected readonly nameInSentenceKey = nameInSentenceKey;

  protected readonly full = computed(
    () => (this.production()?.queue.length ?? 0) >= VALUES.production.queueLimit,
  );

  protected readonly items = computed(() => {
    const resources = this.resources();
    const full = this.full();
    return (this.production()?.options ?? []).map((type) => {
      const { substrate, water } = VALUES.units[type];
      const cost = { substrate, water };
      return { type, cost, disabled: full || missingFor(resources, cost).length > 0 };
    });
  });
}
