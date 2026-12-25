import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Texts } from '../i18n/texts';

/** Counts the dialogs, to give each its own ids. */
let opened = 0;

/**
 * A dialog that stops everything until it is closed. It tells the player the goal when the mission
 * opens (AC-MIS-001.4), which is paused until the button here starts it. Modal, and covers the
 * whole screen, because nothing else can be done until then (AC-MIS-001.5, D-30.8). It only shows
 * what it is given and says that it was closed. The app also uses it to say that the browser
 * refused to save. When it is taken away, the focus goes back to where it was.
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
        [attr.aria-labelledby]="id + '-title'"
        [attr.aria-describedby]="id + '-text'"
        (keydown.enter)="ignoreHeld($event)"
      >
        <h2 [id]="id + '-title'" data-testid="goal-title">{{ heading() }}</h2>
        <p [id]="id + '-text'" data-testid="goal-text">{{ goal }}</p>
        <button
          #startButton
          type="button"
          class="button primary"
          data-testid="goal-start"
          [disabled]="!ready()"
          (click)="start.emit()"
        >
          {{ button() }}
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
  private readonly texts = inject(Texts);
  /** What to tell. Nothing is shown without it. */
  readonly text = input<string>();
  /** What stands above it, and on the button that closes it. Those of a goal if left out. */
  readonly title = input<string>();
  readonly action = input<string>();
  /** How long the button takes no press, if the dialog may come in the middle of play. */
  readonly delayMs = input(0);
  /** The player closed it. */
  readonly start = output();

  /** Its own, because the app's message can be over the goal of a mission. */
  protected readonly id = `goal-${++opened}`;
  protected readonly heading = computed(() => this.title() ?? this.texts.text('hud.goal.title'));
  protected readonly button = computed(() => this.action() ?? this.texts.text('hud.goal.start'));
  private readonly waited = signal(false);
  /** Whether the button can be pressed yet. */
  protected readonly ready = computed(() => this.delayMs() === 0 || this.waited());
  private readonly startButton = viewChild<ElementRef<HTMLButtonElement>>('startButton');

  constructor() {
    // So that Enter starts the mission. The goal comes after the first render, with the mission.
    // A button that can't be pressed yet takes no focus, so it gets it then.
    afterRenderEffect(() => {
      if (this.ready()) this.startButton()?.nativeElement.focus();
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    afterNextRender(() => {
      if (this.delayMs() > 0) timer = setTimeout(() => this.waited.set(true), this.delayMs());
    });
    // Read before the dialog takes the focus.
    const before = document.activeElement;
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    });
  }

  /** The Enter that opened the mission would close the goal unread if it is held down. */
  protected ignoreHeld(event: Event): void {
    if ((event as KeyboardEvent).repeat) event.preventDefault();
  }
}
