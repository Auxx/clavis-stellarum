import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { missingFor, type Resources } from '../../game/economy/resources';
import { type UnitType, VALUES } from '../../game/values';
import { NAMES } from './alerts';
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
      <section [attr.aria-label]="names[now.type]">
        <h2>{{ names[now.type] }}</h2>
        <button
          type="button"
          class="point"
          data-testid="rally-start"
          [attr.aria-pressed]="now.settingPoint"
          (click)="setPoint.emit()"
        >
          {{ now.settingPoint ? 'Pick a place on the map' : 'Gathering point' }}
        </button>
        <!-- While it waits for a place, the map is what the player needs to reach. -->
        @if (!now.settingPoint) {
          <ul class="options" aria-label="Units">
            @for (item of items(); track item.type) {
              <li>
                <button
                  type="button"
                  [attr.data-testid]="'make-' + item.type"
                  [disabled]="item.disabled"
                  (click)="make.emit(item.type)"
                >
                  <span class="name">{{ names[item.type] }}</span>
                  <app-cost-label [cost]="item.cost" [resources]="resources()" />
                </button>
              </li>
            }
          </ul>
          @if (now.queue.length > 0) {
            <ol class="queue" aria-label="Queue">
              @for (type of now.queue; track $index) {
                <li>
                  <button
                    type="button"
                    [attr.data-testid]="'queued-' + $index"
                    [attr.aria-label]="'Remove ' + names[type].toLowerCase() + ' from the queue'"
                    (click)="unmake.emit({ index: $index, unitType: type })"
                  >
                    {{ names[type] }} <span aria-hidden="true">×</span>
                  </button>
                  @if ($first) {
                    <progress
                      max="100"
                      [value]="now.percent"
                      [attr.aria-label]="names[type] + ' progress'"
                    ></progress>
                  }
                </li>
              }
            </ol>
          }
          @if (full()) {
            <p class="full">Queue full</p>
          }
        }
      </section>
    }
  `,
  styles: `
    /* Hangs from the top, with the queue last, so that a queue that grows moves no button
       from under the finger that is filling it. Placed by hand, as the other panels are. */
    :host {
      position: absolute;
      left: var(--safe-left);
      top: var(--safe-top);
      box-sizing: border-box;
      max-width: min(18rem, 100%);
      padding: 0.5rem;
    }

    /* Leaves room for the alerts beside it, which the mission screen narrows to match. */
    @media (max-width: 30rem) {
      :host {
        max-width: 57%;
      }
    }

    section {
      box-sizing: border-box;
      display: grid;
      gap: 0.25rem;
      max-height: calc(100vh - var(--safe-top) - var(--safe-bottom) - 5rem);
      overflow-y: auto;
      padding: 0.5rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: 0.875rem;
      /* Takes the pointer, so that a tap on it is not a tap on the map. A finger scrolls
         it, although the page doesn't move (AC-APP-003.5). */
      pointer-events: auto;
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    h2 {
      margin: 0;
      font-size: 0.875rem;
    }

    ul,
    ol {
      display: grid;
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .full {
      margin: 0;
    }

    /* In rows where there is room, so that it stays short. */
    .queue {
      display: flex;
      flex-wrap: wrap;
    }

    .queue li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    progress {
      width: 5rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0.25rem 0.75rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
      font-size: 0.875rem;
      text-align: left;
    }

    .options button {
      width: 100%;
      line-height: 1.35;
    }

    .name {
      display: block;
    }

    button:disabled {
      border-color: rgb(255 255 255 / 25%);
    }

    button:disabled .name {
      color: #a8a8a8;
    }

    .point[aria-pressed='true'] {
      background: #e4f4fa;
      color: #1b1b1b;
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

  protected readonly names = NAMES;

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
