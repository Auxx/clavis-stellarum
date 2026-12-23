import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CONSTRUCTIBLE_TYPES, type ConstructibleType } from '../../game/buildings/availability';
import type { ConstructionRefusal } from '../../game/buildings/construction';
import { missingFor, type Resources } from '../../game/economy/resources';
import { VALUES } from '../../game/values';
import type { PlacingStatus } from '../input/placement-mode';
import { TOUCH_DEVICE } from './action-bar';
import { NAMES } from './alerts';
import { CostLabel } from './cost-label';
import type { Needs } from './hud-state';

/** The building the player chose to place. */
export interface BuildChoice {
  type: ConstructibleType;
  /** Whether it was chosen by touch, which places it in another way (AC-BLD-002.4). */
  byTouch: boolean;
}

const REFUSALS: Record<ConstructionRefusal, string> = {
  occupied: 'Something is in the way',
  terrain: "Can't build on this ground",
  notRevealed: 'Not explored yet',
  outOfArea: 'Too far from a camp centre',
  cutsMap: 'Would cut off part of the map',
  unavailable: 'Not available',
  busy: 'The camp centre is already building',
  cost: 'Not enough substrate',
};

/**
 * The button that opens the construction menu, the menu (AC-BLD-002.1), and while a building
 * is being placed, the buttons that finish. It only shows what it is given and says what was
 * pressed.
 */
@Component({
  selector: 'app-construction-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CostLabel],
  host: {
    '(contextmenu)': '$event.preventDefault()',
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    @if (placing(); as now) {
      <p role="status">
        {{ names[now.type] }}
        @if (refusal(); as why) {
          <span class="why">{{ why }}</span>
        }
      </p>
      <div class="placing">
        @if (now.byTouch) {
          <button
            type="button"
            data-testid="build-confirm"
            aria-label="Confirm building"
            [disabled]="now.refusal !== null"
            (click)="confirm.emit()"
          >
            Confirm
          </button>
        }
        <button
          type="button"
          data-testid="build-cancel"
          aria-label="Cancel building"
          (click)="dismiss.emit()"
        >
          Cancel
        </button>
      </div>
    } @else {
      <button
        type="button"
        class="toggle"
        data-testid="build-menu"
        aria-controls="construction-list"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        Build
      </button>
      @if (open()) {
        <ul id="construction-list" aria-label="Buildings">
          @for (item of items(); track item.type) {
            <li>
              <button
                type="button"
                [attr.data-testid]="'build-' + item.type"
                [disabled]="item.disabled"
                (click)="pick(item.type, $event)"
              >
                <span class="name">{{ names[item.type] }}</span>
                &ngsp;
                @if (item.needs) {
                  <span class="needs">Needs {{ names[item.needs].toLowerCase() }} first</span>
                  &ngsp;
                }
                <app-cost-label [cost]="item.cost" [resources]="resources()" />
              </button>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    /* The menu hangs from the upper right corner. While placing, what is wrong is said
       there, clear of the alerts, and the buttons are above the action bar, where a thumb
       reaches. Placed by hand, because an absolute box ignores the interface layer's padding. */
    .toggle,
    ul,
    p {
      position: absolute;
      right: calc(var(--safe-right) + 0.5rem);
    }

    .toggle {
      top: calc(var(--safe-top) + 0.5rem);
    }

    ul {
      top: calc(var(--safe-top) + 0.5rem + 44px + 0.5rem);
      /* Leaves the action bar free, and scrolls what doesn't fit. */
      max-height: calc(100% - var(--safe-top) - var(--safe-bottom) - 44px - 44px - 2.5rem);
      overflow-y: auto;
      width: min(16rem, calc(100% - 1rem));
      margin: 0;
      padding: 0;
      list-style: none;
      /* A finger scrolls the list, although the page doesn't move (AC-APP-003.5). */
      pointer-events: auto;
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    li + li {
      margin-top: 0.25rem;
    }

    .placing {
      position: absolute;
      left: var(--safe-left);
      bottom: calc(var(--safe-bottom) + 3.75rem);
      display: flex;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    p {
      top: calc(var(--safe-top) + 0.5rem);
      max-width: 14rem;
      margin: 0;
      padding: 0.25rem 0.75rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: 0.875rem;
      text-align: right;
    }

    .why {
      display: block;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.75rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
      font-size: 0.875rem;
    }

    li button {
      width: 100%;
      padding: 0.25rem 0.75rem;
      text-align: left;
      line-height: 1.35;
    }

    .name,
    .needs {
      display: block;
    }

    .needs {
      font-size: 0.75rem;
    }

    .placing button:disabled {
      opacity: 0.4;
    }

    /* Dimmed by colour, so that why it is disabled stays readable. */
    li button:disabled {
      border-color: rgb(255 255 255 / 25%);
    }

    li button:disabled .name {
      color: #a8a8a8;
    }
  `,
})
export class ConstructionMenu {
  /** The building each one still needs, or null if it is available. */
  readonly needs = input.required<Needs>();
  readonly resources = input.required<Resources>();
  /** What is being placed, if anything. */
  readonly placing = input.required<PlacingStatus | undefined>();
  /** The menu was opened, so what it shows should be up to date. */
  readonly opened = output();
  readonly choose = output<BuildChoice>();
  readonly confirm = output();
  readonly dismiss = output();

  protected readonly names = NAMES;
  protected readonly open = signal(false);
  private readonly touch = inject(TOUCH_DEVICE);

  protected readonly items = computed(() => {
    const needs = this.needs();
    const resources = this.resources();
    return CONSTRUCTIBLE_TYPES.map((type) => {
      const cost = { substrate: VALUES.buildings[type].substrate };
      const missing = needs[type];
      const disabled = missing !== null || missingFor(resources, cost).length > 0;
      return { type, cost, needs: missing, disabled };
    });
  });

  protected readonly refusal = computed(() => {
    const placing = this.placing();
    if (!placing?.refusal) return undefined;
    if (placing.type === 'waterPump' && placing.refusal === 'terrain')
      return 'Water pumps go on ice';
    return REFUSALS[placing.refusal];
  });

  protected toggle(): void {
    this.open.set(!this.open());
    if (this.open()) this.opened.emit();
  }

  protected pick(type: ConstructibleType, event: Event): void {
    // A click from the keyboard has no pointer, and the device decides.
    const { pointerType } = event as PointerEvent;
    this.open.set(false);
    this.choose.emit({ type, byTouch: pointerType ? pointerType !== 'mouse' : this.touch });
  }

  protected onEscape(event: Event): void {
    if (!this.open()) return;
    // Otherwise it would also clear the selection.
    event.stopPropagation();
    this.open.set(false);
  }
}
