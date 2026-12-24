import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

/**
 * A dialog that stops the mission until it is closed. Tells the player the goal when the mission opens (AC-MIS-001.4). The mission is paused
 * until the button here starts it. Modal, and covers the whole screen, because nothing else
 * can be done until then (AC-MIS-001.5, D-30.8). It only shows what it is given and says
 * that it was closed.
 */
@Component({
  selector: 'app-mission-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.open]': '!!text()',
    // A press beside the dialog would take the focus from the button, and Enter and the space
    // bar would stop working.
    '(mousedown)': '$event.preventDefault()',
    '(contextmenu)': '$event.preventDefault()',
  },
  template: `
    @if (text(); as goal) {
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-title"
        aria-describedby="goal-text"
        (keydown.enter)="ignoreHeld($event)"
      >
        <h2 id="goal-title">{{ title() }}</h2>
        <p id="goal-text">{{ goal }}</p>
        <button
          #startButton
          type="button"
          class="button primary"
          data-testid="goal-start"
          (click)="start.emit()"
        >
          {{ action() }}
        </button>
      </section>
    }
  `,
  styles: `
    /* Covers the whole screen, so that nothing under it can be pressed. */
    :host {
      position: fixed;
      inset: 0;
      display: none;
      place-items: center;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      background: var(--ui-cover);
      pointer-events: auto;
      /* A finger dragged over it must not pan the page. */
      touch-action: none;
      /* A long press beside the dialog must not select its text. */
      user-select: none;
      -webkit-touch-callout: none;
    }

    :host(.open) {
      display: grid;
    }

    section {
      box-sizing: border-box;
      display: grid;
      gap: 0.5rem;
      max-width: min(20rem, calc(100% - 1rem));
      padding: 0.75rem;
      border-radius: 8px;
      background: var(--ui-dialog);
      color: var(--ui-text);
      font-size: 0.9375rem;
      line-height: 1.375rem;
      text-align: center;
      text-wrap: balance;
    }

    h2,
    p {
      margin: 0;
    }

    /* A long text scrolls, above the button. */
    p {
      max-height: calc(100dvh - var(--safe-top) - var(--safe-bottom) - 9rem);
      overflow-y: auto;
      /* Room for a line that is a part of a pixel too high, or it would scroll already. */
      padding: 1px 0;
      white-space: pre-line;
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    h2 {
      font-size: 1rem;
    }
  `,
})
export class MissionGoal {
  /** What to tell. Nothing is shown without it. */
  readonly text = input<string>();
  /** What stands above it, and on the button that closes it. */
  readonly title = input('Goal');
  readonly action = input('Start');
  /** The player closed it. */
  readonly start = output();

  private readonly startButton = viewChild<ElementRef<HTMLButtonElement>>('startButton');

  constructor() {
    // So that Enter starts the mission. The goal comes after the first render, with the mission.
    afterRenderEffect(() => this.startButton()?.nativeElement.focus());
  }

  /** The Enter that opened the mission would close the goal unread if it is held down. */
  protected ignoreHeld(event: Event): void {
    if ((event as KeyboardEvent).repeat) event.preventDefault();
  }
}
