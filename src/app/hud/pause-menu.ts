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

type Choice = 'restart' | 'leave';

const LABELS: Record<Choice, string> = { restart: 'Restart', leave: 'Leave' };

/**
 * The button and the space bar that pause and continue (AC-MIS-004.1), and while paused the
 * menu that restarts or leaves after asking (AC-MIS-004.4). Not modal, because the player
 * goes on looking around and giving orders (AC-MIS-004.2). It only shows what it is given
 * and says what was pressed.
 */
@Component({
  selector: 'app-pause-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.paused]': 'paused()',
    '(contextmenu)': '$event.preventDefault()',
  },
  template: `
    <div class="panel">
      <div class="top">
        <!-- The same button in both states, so that it keeps the focus. -->
        <button #toggleButton type="button" data-testid="pause-toggle" (click)="toggled.emit()">
          {{ paused() ? 'Continue' : 'Pause' }}
        </button>
        <div class="text">
          <!-- Always there, because a screen reader only announces what is added to it. -->
          <div aria-live="polite">
            @if (paused()) {
              <p class="title">Paused</p>
            }
          </div>
          @if (asking(); as choice) {
            <p id="pause-question">{{ labels[choice] }} the mission? Your progress will be lost.</p>
          }
        </div>
      </div>
      @if (paused()) {
        <!-- Cancel takes the place of the button that was pressed, so that a second press of
             a double one does no harm. -->
        @if (asking(); as choice) {
          <div class="choices" [class.swapped]="choice === 'leave'">
            <button
              #cancelButton
              type="button"
              data-testid="pause-cancel"
              aria-describedby="pause-question"
              (click)="cancel()"
            >
              Cancel
            </button>
            <button
              type="button"
              class="confirm"
              data-testid="pause-confirm"
              aria-describedby="pause-question"
              (click)="confirm(choice)"
            >
              {{ labels[choice] }}
            </button>
          </div>
        } @else {
          <div class="choices">
            <button type="button" data-testid="pause-restart" (click)="asking.set('restart')">
              Restart
            </button>
            <button type="button" data-testid="pause-leave" (click)="asking.set('leave')">
              Leave
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    /* The mission screen places it in the upper right corner, above the debug overlay. */
    :host {
      display: block;
      width: fit-content;
      margin-left: auto;
    }

    .panel {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0.25rem;
      padding: 0.25rem;
      border-radius: 4px;
      color: #fff;
      font-size: 0.875rem;
      line-height: 1.25rem;
      text-align: center;
    }

    /* Narrow, to fit beside the panel on the left of the smallest phone. */
    :host(.paused) .panel {
      box-sizing: border-box;
      width: 9.5rem;
      background: rgb(0 0 0 / 75%);
      pointer-events: auto;
    }

    .top {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.25rem;
    }

    .text {
      align-self: stretch;
      text-wrap: balance;
    }

    p {
      margin: 0;
    }

    .title {
      font-weight: 700;
    }

    .choices {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.25rem;
    }

    .swapped .confirm {
      order: -1;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.5rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
    }

    /* A phone in landscape has width to spare and little height, so the text goes beside
       the button, clear of the alerts below. */
    @media (orientation: landscape) and (max-height: 30rem) {
      :host(.paused) .panel {
        /* Not over the panel on the left, which is up to 18rem wide. */
        width: min(18rem, calc(100vw - 19rem - var(--safe-left) - var(--safe-right)));
      }

      .top {
        flex-direction: row-reverse;
        align-items: center;
        gap: 0.5rem;
      }

      .text {
        flex: 1;
      }
    }
  `,
})
export class PauseMenu {
  readonly paused = input.required<boolean>();
  /** The button or the space bar asks to pause or to continue. */
  readonly toggled = output();
  readonly restart = output();
  readonly leave = output();

  protected readonly labels = LABELS;
  /** What is being asked about. Dropped when the mission pauses or continues. */
  protected readonly asking = linkedSignal<boolean, Choice | undefined>({
    source: () => this.paused(),
    computation: () => undefined,
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly toggleButton = viewChild.required<ElementRef<HTMLButtonElement>>('toggleButton');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');
  /** Whether the space bar that is down was taken here. */
  private tookSpace = false;

  constructor() {
    // The button that asked is gone, and Cancel is the safe one.
    afterRenderEffect(() => this.cancelButton()?.nativeElement.focus());
    // On their way down to the button that has the focus, because one that handles its own keys,
    // such as the heading of an accordion, stops them on their way up.
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    window.addEventListener('keydown', (event) => this.onKeyDown(event), options);
    window.addEventListener('keyup', (event) => this.onKeyUp(event), options);
    inject(DestroyRef).onDestroy(() => listeners.abort());
  }

  protected cancel(): void {
    this.toggleButton().nativeElement.focus();
    this.asking.set(undefined);
  }

  protected confirm(choice: Choice): void {
    if (choice === 'restart') this.restart.emit();
    else this.leave.emit();
  }

  private onKeyDown(event: KeyboardEvent): void {
    // Held down, Enter would go on to press the button that gets the focus next.
    if (event.key === 'Enter' && event.repeat && this.host.contains(document.activeElement)) {
      event.preventDefault();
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
    if (!event.repeat) this.toggled.emit();
  }

  /** Firefox presses the focused button when the key goes up, unless this is prevented too. */
  private onKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space' || !this.tookSpace) return;
    event.preventDefault();
    event.stopPropagation();
    this.tookSpace = false;
  }
}
