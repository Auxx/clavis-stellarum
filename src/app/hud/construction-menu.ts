import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { CONSTRUCTIBLE_TYPES, type ConstructibleType } from '../../game/buildings/availability';
import { type ConstructionRefusal, costOf } from '../../game/buildings/construction';
import { missingFor, type Resources } from '../../game/economy/resources';
import type { PlacingStatus } from '../input/placement-mode';
import type { Point } from '../render/camera';
import { TOUCH_DEVICE } from './action-bar';
import { NAMES } from './alerts';
import { CostLabel } from './cost-label';
import type { Needs } from './hud-state';

/** The building the player chose to place. */
export interface BuildChoice {
  type: ConstructibleType;
  /** Whether it was chosen by touch, which places it in another way (AC-BLD-002.4). */
  byTouch: boolean;
  /** Where on the screen the mouse chose it, if it did. */
  mouse: Point | undefined;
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
 * How long the menu ignores presses after placing ends. A bit longer than a double tap, whose
 * second press would otherwise choose what comes back under the finger.
 */
const SETTLE_MS = 400;

/**
 * The construction menu of a selected camp centre (AC-BLD-002.1), and while a building is
 * being placed, its name and the buttons that finish. It only shows what it is given and
 * says what was pressed.
 */
@Component({
  selector: 'app-construction-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CostLabel],
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <div class="corner">
      <!-- Always there, because a screen reader only announces what is added to it. -->
      <div class="status" role="status">
        @if (placing(); as now) {
          <p>
            {{ names[now.type] }}
            @if (refusal(); as why) {
              <span class="why">{{ why }}</span>
            }
          </p>
        } @else if (shown() && constructing()) {
          <!-- The menu comes back with its line already in it, which would not be announced. -->
          <span class="announcement">Constructing: {{ names[constructing()!].toLowerCase() }}</span>
        }
      </div>
      @if (shown() && !placing()) {
        <section tabindex="-1" [attr.aria-label]="names.campCentre">
          <h2>{{ names.campCentre }}</h2>
          @if (constructing(); as type) {
            <p class="busy" aria-hidden="true">Constructing: {{ names[type].toLowerCase() }}</p>
          }
          <ul aria-label="Buildings">
            @for (item of items(); track item.type) {
              <li>
                <button
                  type="button"
                  class="option"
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
        </section>
      }
    </div>
    @if (placing(); as now) {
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
    }
  `,
  styleUrl: './panel.css',
  styles: `
    /* While placing, what is wrong is said where the menu was, clear of the alerts, and the
       buttons are above the action bar, where a thumb reaches. */
    .placing {
      position: absolute;
      left: var(--safe-left);
      bottom: calc(var(--safe-bottom) + 3.75rem);
      display: flex;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    .placing button {
      padding: 0 0.75rem;
      text-align: center;
    }

    .placing button:disabled {
      opacity: 0.4;
    }

    .status {
      max-width: 14rem;
    }

    p {
      margin: 0;
      padding: 0.25rem 0.75rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: 0.875rem;
    }

    .busy {
      padding: 0.25rem 0;
      background: none;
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

    .why,
    .needs {
      display: block;
    }

    .needs {
      font-size: 0.75rem;
    }
  `,
})
export class ConstructionMenu {
  /** Whether a camp centre is selected, so that the menu shows. */
  readonly shown = input.required<boolean>();
  /** The building each one still needs, or null if it is available. */
  readonly needs = input.required<Needs>();
  readonly resources = input.required<Resources>();
  /** What is being placed, if anything. */
  readonly placing = input.required<PlacingStatus | undefined>();
  /** What the camp centre is constructing, which disables every building (AC-BLD-002.11). */
  readonly constructing = input.required<ConstructibleType | undefined>();
  readonly choose = output<BuildChoice>();
  readonly confirm = output();
  readonly dismiss = output();

  protected readonly names = NAMES;
  private readonly touch = inject(TOUCH_DEVICE);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Whether a button that is about to be replaced has the focus. */
  private hadFocus = false;
  /** When placing last ended. */
  private placedMs = -Infinity;
  /** What was chosen last, where the focus returns after placing. */
  private chosen: ConstructibleType | undefined;

  constructor() {
    // What can take the focus: the buttons that show, and which of them are disabled.
    const buttons = computed(() =>
      [this.placing() !== undefined, this.shown(), ...this.items().map((i) => i.disabled)].join(),
    );
    // Runs before the buttons change, and the other one after. Without them, the focus would
    // be lost with the button that had it.
    effect(() => {
      buttons();
      this.hadFocus = this.host.contains(document.activeElement);
    });
    afterRenderEffect(() => {
      buttons();
      if (!this.hadFocus || this.keepsFocus()) return;
      this.focusTarget()?.focus();
    });
    let wasPlacing = false;
    effect(() => {
      const isPlacing = this.placing() !== undefined;
      if (wasPlacing && !isPlacing) this.placedMs = performance.now();
      wasPlacing = isPlacing;
    });
  }

  /** Whether the focus is still in here, and not on a button that has just been disabled. */
  private keepsFocus(): boolean {
    const focused = document.activeElement;
    return this.host.contains(focused) && !focused?.matches(':disabled');
  }

  /**
   * The cancel button while placing. In the menu the building chosen last, or else the first
   * that can be chosen, or else the panel. Nothing if the menu is gone.
   */
  private focusTarget(): HTMLElement | null {
    const find = (selector: string) => this.host.querySelector<HTMLElement>(selector);
    return (
      find('[data-testid="build-cancel"]') ??
      find(`[data-testid="build-${this.chosen}"]:enabled`) ??
      find('.option:enabled') ??
      find('section')
    );
  }

  protected readonly items = computed(() => {
    const needs = this.needs();
    const busy = this.constructing() !== undefined;
    const resources = this.resources();
    return CONSTRUCTIBLE_TYPES.map((type) => {
      const cost = costOf(type);
      const missing = needs[type];
      const disabled = busy || missing !== null || missingFor(resources, cost).length > 0;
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

  protected pick(type: ConstructibleType, event: Event): void {
    // A click from the keyboard has no pointer, and the device decides.
    const { pointerType, clientX, clientY } = event as PointerEvent;
    if (pointerType && performance.now() - this.placedMs < SETTLE_MS) return;
    this.chosen = type;
    this.choose.emit({
      type,
      byTouch: pointerType ? pointerType !== 'mouse' : this.touch,
      mouse: pointerType === 'mouse' ? { x: clientX, y: clientY } : undefined,
    });
  }
}
