import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { GoalSign } from './goal-sign';
import type { GoalView } from './hud-state';
import { MessageHistory, type MessageView } from './message-history';
import { pressedTooSoon } from './settle';
import { type TextKey, Texts } from '../i18n/texts';

type Choice = 'restart' | 'leave';

const LABELS: Record<Choice, TextKey> = { restart: 'hud.pause.restart', leave: 'hud.pause.leave' };
const QUESTIONS: Record<Choice, TextKey> = {
  restart: 'hud.pause.restartQuestion',
  leave: 'hud.pause.leaveQuestion',
};

/**
 * The button and the space bar that pause and continue (AC-MIS-004.1), and while paused the
 * menu that restarts or leaves after asking (AC-MIS-004.4). Not modal, because the player
 * goes on looking around and giving orders (AC-MIS-004.2). In a story mission it lists the goals
 * so far (AC-STO-003.5). It only shows what it is given
 * and says what was pressed.
 */
@Component({
  selector: 'app-pause-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GoalSign, MessageHistory],
  host: {
    '(contextmenu)': '$event.preventDefault()',
    '[class.viewing]': 'viewing()',
  },
  template: `
    <!-- The same button in both states, so that it keeps the focus. -->
    <button
      #toggleButton
      type="button"
      class="button text"
      [class.continues]="paused()"
      data-testid="pause-toggle"
      (click)="toggled.emit()"
    >
      {{ texts.text(paused() ? 'hud.pause.continue' : 'hud.pause.pause') }}
    </button>
    <!-- Always there, because a screen reader only announces what is added to it. -->
    <div class="announcement" aria-live="polite">
      {{ paused() ? texts.text('hud.pause.paused') : '' }}
    </div>
    @if (paused()) {
      <section
        #panel
        class="panel"
        role="dialog"
        aria-labelledby="pause-title"
        [class.with-goals]="goals().length > 0 && !viewing()"
        [class.with-messages]="viewing()"
      >
        <h2 id="pause-title">
          {{ texts.text(viewing() ? 'hud.pause.messages' : 'hud.pause.paused') }}
        </h2>
        @if (viewing()) {
          <app-message-history [messages]="messages() ?? []" (back)="closeMessages()" />
        } @else {
          @if (goals().length > 0) {
            <ul [attr.aria-label]="texts.text('hud.pause.goals')">
              @for (goal of goals(); track goal.id) {
                <li [class.done]="goal.done">
                  <app-goal-sign [done]="goal.done" />
                  <span>{{ goal.text }}</span>
                  &ngsp;
                  @if (!goal.done && goal.amount) {
                    <span class="amount">{{ goal.amount }}</span>
                  }
                </li>
              }
            </ul>
          }
          <div class="controls">
            @if (asking(); as choice) {
              <p id="pause-question">
                {{ texts.text(questions[choice]) }}
              </p>
              <div class="choices">
                <button
                  #cancelButton
                  type="button"
                  class="button"
                  data-testid="pause-cancel"
                  aria-describedby="pause-question"
                  (click)="cancel()"
                >
                  {{ texts.text('hud.pause.cancel') }}
                </button>
                <button
                  type="button"
                  class="button primary"
                  data-testid="pause-confirm"
                  aria-describedby="pause-question"
                  (click)="confirm(choice, $event)"
                >
                  {{ texts.text(labels[choice]) }}
                </button>
              </div>
            } @else {
              <div class="choices">
                <button
                  type="button"
                  class="button"
                  data-testid="pause-restart"
                  (click)="ask('restart')"
                >
                  {{ texts.text('hud.pause.restart') }}
                </button>
                <button
                  type="button"
                  class="button"
                  data-testid="pause-leave"
                  (click)="ask('leave')"
                >
                  {{ texts.text('hud.pause.leave') }}
                </button>
              </div>
              <div class="choices more">
                @if (messages(); as all) {
                  <button
                    #messagesButton
                    type="button"
                    class="button"
                    data-testid="pause-messages"
                    [disabled]="all.length === 0"
                    (click)="viewing.set(true)"
                  >
                    {{
                      texts.text('hud.pause.messagesButton', { count: texts.number(all.length) })
                    }}
                  </button>
                }
                <button
                  type="button"
                  class="button"
                  data-testid="pause-settings"
                  (click)="settingsOpened.emit()"
                >
                  {{ texts.text('hud.pause.settings') }}
                </button>
              </div>
              <button
                type="button"
                class="button primary"
                data-testid="pause-continue"
                (click)="resume($event)"
              >
                {{ texts.text('hud.pause.continue') }}
              </button>
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    /* The mission screen places the button with the other global actions. */
    :host {
      display: contents;
    }

    /* Looks like the goal, but nothing covers the map around it, so that the player can go on
       giving orders (AC-MIS-004.2). */
    .panel {
      position: fixed;
      /* Between the resource bar and the actions at the bottom. */
      inset: var(--hud-top) var(--safe-right) var(--hud-bottom) var(--safe-left);
      z-index: var(--layer-dialog);
      box-sizing: border-box;
      display: grid;
      gap: 0.75rem;
      width: min(18rem, calc(100% - 1rem));
      height: fit-content;
      margin: auto;
      padding: 1rem;
      border-radius: 8px;
      background: var(--ui-dialog);
      color: var(--ui-text);
      font-size: 0.9375rem;
      line-height: 1.375rem;
      text-align: center;
      text-wrap: balance;
      pointer-events: auto;
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: 1rem;
    }

    .controls {
      display: grid;
      gap: 0.75rem;
    }

    /* The goals scroll if there is no room for all. The buttons always show. */
    .with-goals {
      display: flex;
      flex-direction: column;
      width: min(20rem, calc(100% - 1rem));
      max-height: calc(100dvh - var(--hud-top) - var(--hud-bottom) - 0.5rem);
    }

    .with-goals .controls {
      flex: none;
    }

    /* As high as the two rows above Continue, so that the answers come where Continue was, and
       the dialog keeps its height. */
    #pause-question {
      display: grid;
      align-content: center;
      min-height: calc(88px + 0.75rem);
    }

    .with-messages {
      display: flex;
      flex-direction: column;
      width: min(27rem, calc(100% - 1rem));
      max-height: calc(100dvh - var(--hud-top) - var(--hud-bottom) - 0.5rem);
    }

    ul {
      display: grid;
      gap: 0.375rem;
      min-height: 0;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
      text-align: left;
      text-wrap: wrap;
      /* A finger scrolls it, although the page doesn't move (AC-APP-003.5). */
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    li {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
    }

    li app-goal-sign {
      margin-top: 0.125rem;
    }

    li.done {
      color: rgb(var(--ui-light) / 65%);
    }

    .amount {
      flex: none;
      margin-left: auto;
      color: var(--ui-goal);
      font-variant-numeric: tabular-nums;
    }

    .choices {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }

    /* "Settings" has the row to itself where there are no messages. */
    .more > :only-child {
      grid-column: 1 / -1;
    }

    /* On a low screen the goals are beside the buttons. */
    @media (max-height: 30rem) {
      .with-goals {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 16rem;
        grid-template-rows: auto minmax(0, 1fr);
        gap: 0.5rem 1rem;
        width: min(36rem, calc(100% - 1rem));
        padding: 0.75rem;
      }

      .with-goals h2 {
        grid-column: 1 / -1;
      }

      .with-goals #pause-question {
        min-height: calc(88px + 0.5rem);
      }

      /* Without goals there is no room for a third row, so "Settings" goes beside Continue. */
      .panel:not(.with-goals, .with-messages) .controls {
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem 0.5rem;
      }

      .panel:not(.with-goals, .with-messages) :is(.choices:not(.more), #pause-question) {
        grid-column: 1 / -1;
        min-height: 44px;
      }

      .with-messages {
        gap: 0.5rem;
        padding: 0.75rem;
      }

      ul,
      .with-goals .controls {
        align-content: start;
      }

      .with-goals .controls {
        gap: 0.5rem;
      }
    }

    /* A menu on the left needs the room. On a narrow phone the dialog makes way for it, and the
       button at the bottom still continues. */
    @media (max-width: 56rem) {
      :host(.beside-panel) .panel {
        left: calc(var(--safe-left) + 18rem);
        max-width: calc(100% - var(--safe-left) - var(--safe-right) - 19rem);
      }
    }

    /* The messages are wider than the rest, and meet the menu sooner. */
    @media (max-width: 63rem) {
      :host(.beside-panel) .with-messages {
        left: calc(var(--safe-left) + 18rem);
        max-width: calc(100% - var(--safe-left) - var(--safe-right) - 19rem);
      }
    }

    /* With the goals beside the buttons it is wider, and meets the menu sooner. */
    @media (max-width: 72rem) and (max-height: 30rem) {
      :host(.beside-panel) .with-goals {
        /* The goals need the room more than the buttons. */
        grid-template-columns: minmax(0, 1fr) 13rem;
        left: calc(var(--safe-left) + 18rem);
        max-width: calc(100% - var(--safe-left) - var(--safe-right) - 19rem);
      }
    }

    @media (max-width: 40rem) {
      :host(.beside-panel) .panel {
        display: none;
      }
    }

    /* On a phone it makes way for the minimap too, and Pause for "Close map" (AC-RAD-003.2). The
       button still continues. */
    @media not ((min-width: 40.01rem) and (min-height: 37.5rem)) {
      :host(.map-open) .panel,
      :host(.map-open) > .button:not(.continues) {
        display: none;
      }
    }

    /* On a low screen it goes right above the actions, clear of a warning of two lines. */
    @media (max-height: 26rem) {
      .panel {
        margin-bottom: 0;
      }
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
  `,
})
export class PauseMenu {
  protected readonly texts = inject(Texts);
  readonly paused = input.required<boolean>();
  /** Every goal so far, the oldest first. None in a mission without a story. */
  readonly goals = input<readonly GoalView[]>([]);
  /**
   * Every radio message so far, the oldest first. Undefined in a mission that has no radio, which
   * has no button for them.
   */
  readonly messages = input<readonly MessageView[]>();
  /** The button or the space bar asks to pause or to continue. */
  readonly toggled = output();
  readonly restart = output();
  readonly leave = output();
  readonly settingsOpened = output();
  /** Whether the settings cover the mission. No key does anything here then (AC-SET-001.2). */
  readonly covered = input(false);

  protected readonly labels = LABELS;
  protected readonly questions = QUESTIONS;
  /** What is being asked about. Dropped when the mission pauses or continues. */
  protected readonly asking = linkedSignal<boolean, Choice | undefined>({
    source: () => this.paused(),
    computation: () => undefined,
  });
  /** Whether the past messages are shown in place of the buttons. Dropped like `asking`. */
  protected readonly viewing = linkedSignal<boolean, boolean>({
    source: () => this.paused(),
    computation: () => false,
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly toggleButton = viewChild.required<ElementRef<HTMLButtonElement>>('toggleButton');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly messagesButton = viewChild<ElementRef<HTMLButtonElement>>('messagesButton');
  /** When what the dialog shows last changed under a press. */
  private appearedMs = 0;
  /** Whether the focus belongs on the "Messages" button as soon as it is back. */
  private returning = false;
  /** Whether the space bar that is down was taken here. */
  private tookSpace = false;

  constructor() {
    // The button that asked is gone, and Cancel is the safe one.
    afterRenderEffect(() => this.cancelButton()?.nativeElement.focus());
    afterRenderEffect(() => {
      const button = this.messagesButton();
      if (!this.returning || !button) return;
      this.returning = false;
      button.nativeElement.focus();
    });
    // On their way down to the button that has the focus, because one that handles its own keys,
    // such as the heading of an accordion, stops them on their way up.
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    window.addEventListener('keydown', (event) => this.onKeyDown(event), options);
    window.addEventListener('keyup', (event) => this.onKeyUp(event), options);
    inject(DestroyRef).onDestroy(() => listeners.abort());
  }

  protected closeMessages(): void {
    this.appearedMs = performance.now();
    this.returning = true;
    this.viewing.set(false);
  }

  /** Not on a narrow phone while a menu is open, because the dialog makes way for it. */
  private panelShows(): boolean {
    const panel = this.panel()?.nativeElement;
    return panel !== undefined && getComputedStyle(panel).display !== 'none';
  }

  protected cancel(): void {
    this.appearedMs = performance.now();
    this.toggleButton().nativeElement.focus();
    this.asking.set(undefined);
  }

  protected ask(choice: Choice): void {
    this.appearedMs = performance.now();
    this.asking.set(choice);
  }

  /** The second press of a double one on the button that asked does nothing (AC-APP-003.7). */
  protected confirm(choice: Choice, event: Event): void {
    if (pressedTooSoon(event, this.appearedMs)) return;
    if (choice === 'restart') this.restart.emit();
    else this.leave.emit();
  }

  /**
   * Continue appears where "Cancel" and "Back" were, so the second press of a double one on them
   * does nothing (AC-MIS-004.7).
   */
  protected resume(event: Event): void {
    if (pressedTooSoon(event, this.appearedMs)) return;
    this.toggled.emit();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.covered()) return;
    // Held down, Enter would go on to press the button that gets the focus next.
    if (event.key === 'Enter' && event.repeat && this.host.contains(document.activeElement)) {
      event.preventDefault();
    }
    // Held down, it counts once, also when the press before made the dialog show again.
    const isBack = event.key === 'Escape' && !event.repeat && (this.viewing() || this.asking());
    if (isBack && this.panelShows()) {
      // Back from the messages or the question, and nothing else that listens for Escape.
      event.preventDefault();
      event.stopPropagation();
      if (this.viewing()) this.closeMessages();
      else this.cancel();
      return;
    }
    if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey) return;
    // Forgotten if the window lost the focus before the key went up.
    if (!event.repeat) this.tookSpace = false;
    // The other buttons here are pressed with it, as usual.
    const focused = document.activeElement;
    if (this.host.contains(focused) && focused !== this.toggleButton().nativeElement) return;
    // Or a button that still has the focus from a click would be pressed too.
    event.preventDefault();
    event.stopPropagation();
    this.tookSpace = true;
    // A press of the button, so that it is heard like one.
    if (!event.repeat) this.toggleButton().nativeElement.click();
  }

  /** Firefox presses the focused button when the key goes up, unless this is prevented too. */
  private onKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space' || !this.tookSpace) return;
    event.preventDefault();
    event.stopPropagation();
    this.tookSpace = false;
  }
}
