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
 * until it is closed, by the button here or by continuing from the pause menu, which is the
 * same pause (D-30.1). Not modal, because the player may look around as in any pause
 * (AC-MIS-004.2). It only shows what it is given and says that it was closed.
 */
@Component({
  selector: 'app-mission-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (text(); as goal) {
      <section
        role="dialog"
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
    /* In the middle, clear of the pause menu in the upper right corner. Placed by
       hand, because an absolute box ignores the interface layer's padding. */
    :host {
      position: absolute;
      top: 50%;
      left: var(--safe-left);
      right: var(--safe-right);
      display: flex;
      justify-content: center;
      transform: translateY(-50%);
      pointer-events: none;
    }

    /* A phone in landscape is too low to have it under the pause menu, which is up to 18rem
       wide there, so it goes beside it. */
    @media (orientation: landscape) and (max-height: 30rem) {
      :host {
        right: calc(18.5rem + var(--safe-right));
      }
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
      /* A tap on it is not a tap on the map. */
      pointer-events: auto;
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
