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
 * Tells the player the goal when the mission opens (AC-MIS-001.4). The mission is paused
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
        <h2 id="goal-title">Goal</h2>
        <p id="goal-text">{{ goal }}</p>
        <button #startButton type="button" data-testid="goal-start" (click)="start.emit()">
          Start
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
      background: rgb(0 0 0 / 55%);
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
      border-radius: 4px;
      background: rgb(0 0 0 / 85%);
      color: #fff;
      font-size: 0.9375rem;
      line-height: 1.375rem;
      text-align: center;
      text-wrap: balance;
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: 1rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 1rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
    }
  `,
})
export class MissionGoal {
  /** What to tell. Nothing is shown without it. */
  readonly text = input<string>();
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
