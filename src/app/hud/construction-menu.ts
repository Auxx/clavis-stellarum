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
import { costOf } from '../../game/buildings/construction';
import { missingFor, type Resources } from '../../game/economy/resources';
import type { PlacingStatus } from '../input/placement-mode';
import type { Point } from '../render/camera';
import { TOUCH_DEVICE } from './action-bar';
import { Texts } from '../i18n/texts';
import { nameInSentenceKey, nameKey } from './names';
import { CostLabel } from './cost-label';
import type { Construction, Needs } from './hud-state';
import { SETTLE_MS } from './settle';

/** The building the player chose to place. */
export interface BuildChoice {
  type: ConstructibleType;
  /** Whether it was chosen by touch, which places it in another way (AC-BLD-002.4). */
  byTouch: boolean;
  /** Where on the screen the mouse chose it, if it did. */
  mouse: Point | undefined;
}

/** What a building is for. The menu has a space between the groups (AC-BLD-002.15). */
const GROUP: Record<ConstructibleType, 'resources' | 'units' | 'defence'> = {
  fuelPlant: 'resources',
  substrateRefinery: 'resources',
  waterPump: 'resources',
  fuelRig: 'resources',
  capacitorBank: 'resources',
  barracks: 'units',
  vehicleFactory: 'units',
  radar: 'defence',
  gunTurret: 'defence',
  wall: 'defence',
};

/**
 * The construction menu of a selected camp centre (AC-BLD-002.1), and while a building is
 * being placed, the buttons that finish. It only shows what it is given and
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
        @if (shown() && !placing() && constructing(); as now) {
          <!-- The menu comes back with its row already in it, which would not be announced. -->
          <span class="announcement">{{ constructingText(now.type) }}</span>
        }
      </div>
      @if (shown() && !placing()) {
        <section
          tabindex="-1"
          animate.enter="slide-in"
          animate.leave="slide-out"
          [attr.aria-label]="texts.text(nameKey('campCentre'))"
        >
          <h2>{{ texts.text(nameKey('campCentre')) }}</h2>
          <ul [attr.aria-label]="texts.text('hud.construction.buildings')">
            @for (item of items(); track item.type) {
              <li [class.set-apart]="item.startsGroup">
                <button
                  type="button"
                  class="button option"
                  [attr.data-testid]="'build-' + item.type"
                  [disabled]="item.disabled"
                  (click)="pick(item.type, $event)"
                >
                  <span class="name">{{ texts.text(nameKey(item.type)) }}</span>
                  &ngsp;
                  @if (item.needs) {
                    <span class="needs">{{
                      texts.text('hud.construction.needs', {
                        name: texts.text(nameInSentenceKey(item.needs)),
                      })
                    }}</span>
                    &ngsp;
                  }
                  <app-cost-label [cost]="item.cost" [resources]="resources()" />
                </button>
              </li>
            }
          </ul>
          @if (row(); as now) {
            <!-- Below the list, so that no button moves when it comes or goes. -->
            <div class="constructing">
              <div class="filling">
                <progress
                  max="100"
                  [value]="now.percent"
                  [attr.aria-label]="
                    texts.text('hud.construction.progress', { name: texts.text(nameKey(now.type)) })
                  "
                ></progress>
                <button
                  type="button"
                  class="button"
                  data-testid="constructing-cancel"
                  [attr.aria-label]="
                    texts.text('hud.construction.cancelConstructing', { name: now.inSentence })
                  "
                  [disabled]="now.id === undefined"
                  (click)="cancelConstruction.emit(now.id!)"
                >
                  {{ now.name }} <span aria-hidden="true">×</span>
                </button>
              </div>
            </div>
          }
        </section>
      }
    </div>
    @if (placing(); as now) {
      <div class="placing">
        @if (now.byTouch) {
          <button
            type="button"
            class="button text"
            data-testid="build-confirm"
            data-sound="none"
            [attr.aria-label]="line() ? null : texts.text('hud.construction.confirmBuilding')"
            [disabled]="now.refusal !== null"
            (click)="confirm.emit()"
          >
            @if (line(); as walls) {
              {{ texts.count('hud.construction.confirmWalls', walls.count) }}
              &ngsp;
              <app-cost-label [cost]="walls.cost" [resources]="resources()" />
            } @else {
              {{ texts.text('hud.construction.confirm') }}
            }
          </button>
        } @else if (line(); as walls) {
          <!-- The button of the mouse confirms, so what it would build is beside it. -->
          <p class="line">
            {{ texts.count('hud.construction.walls', walls.count) }}
            &ngsp;
            <app-cost-label [cost]="walls.cost" [resources]="resources()" />
          </p>
        }
        <button
          type="button"
          class="button text"
          data-testid="build-cancel"
          [attr.aria-label]="texts.text('hud.construction.cancelLabel')"
          (click)="dismiss.emit()"
        >
          {{ texts.text('hud.construction.cancel') }}
        </button>
      </div>
    }
  `,
  styleUrl: './panel.css',
  styles: `
    /* While placing, the buttons take the place of the unit actions, where a thumb reaches. What
       is wrong is a notification. */
    .placing {
      position: absolute;
      right: var(--unit-right);
      bottom: var(--unit-bottom);
      display: flex;
      flex-direction: var(--actions-direction);
      align-items: flex-end;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    .line {
      margin: 0;
      padding: 0.25rem 0.75rem;
      border-radius: 6px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font-weight: 700;
    }

    /* Stays in view at the bottom when the list scrolls, over the padding of the panel too. */
    .constructing {
      position: sticky;
      bottom: -0.5rem;
      margin-bottom: -0.5rem;
      padding: 0.5rem 0;
      background: var(--ui-bar);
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
  readonly constructing = input.required<Construction | undefined>();
  /** The id of the building to cancel, or of a wall of the line. */
  readonly cancelConstruction = output<number>();
  readonly choose = output<BuildChoice>();
  readonly confirm = output();
  readonly dismiss = output();

  protected readonly texts = inject(Texts);
  protected readonly nameKey = nameKey;
  protected readonly nameInSentenceKey = nameInSentenceKey;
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
      [
        this.placing() !== undefined,
        this.shown(),
        this.constructing() !== undefined,
        ...this.items().map((i) => i.disabled),
      ].join(),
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
    // The group of the previous building that shows, as a mission can leave buildings out.
    let before: (typeof GROUP)[ConstructibleType] | undefined;
    // Only what the mission offers is in `needs` (AC-TUT-001.2).
    return CONSTRUCTIBLE_TYPES.flatMap((type) => {
      const missing = needs[type];
      if (missing === undefined) return [];
      const cost = costOf(type);
      const disabled = busy || missing !== null || missingFor(resources, cost).length > 0;
      const startsGroup = before !== undefined && before !== GROUP[type];
      before = GROUP[type];
      return [{ type, cost, needs: missing, disabled, startsGroup }];
    });
  });

  /** What the row says of the construction: a building's name, or how many walls are left. */
  protected readonly row = computed(() => {
    const now = this.constructing();
    if (!now) return undefined;
    const { count, type } = now;
    const walls =
      count === undefined ? undefined : this.texts.count('hud.construction.walls', count);
    return {
      ...now,
      name: walls ?? this.texts.text(nameKey(type)),
      inSentence: walls ?? this.texts.text(nameInSentenceKey(type)),
    };
  });

  /** The line of walls that would be constructed, if there is one (AC-BLD-006.2). */
  protected readonly line = computed(() => {
    const { walls = 0, substrate = 0 } = this.placing() ?? {};
    if (walls === 0) return undefined;
    return { count: walls, cost: { substrate } };
  });

  protected constructingText(type: ConstructibleType): string {
    const name = this.texts.text(nameInSentenceKey(type));
    return this.texts.text('hud.construction.constructing', { name });
  }

  protected pick(type: ConstructibleType, event: Event): void {
    // A click from the keyboard has no pointer, and the device decides.
    const { pointerType, clientX, clientY } = event as PointerEvent;
    if (pointerType && performance.now() - this.placedMs < SETTLE_MS) {
      // So that it isn't heard either.
      event.preventDefault();
      return;
    }
    this.chosen = type;
    this.choose.emit({
      type,
      byTouch: pointerType ? pointerType !== 'mouse' : this.touch,
      mouse: pointerType === 'mouse' ? { x: clientX, y: clientY } : undefined,
    });
  }
}
