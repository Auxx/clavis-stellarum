import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { type Line, roleKeyOf } from '../../game/story/dialogue';
import type { PersonId } from '../../game/story/people';
import { personName } from '../hud/names';
import { Portrait } from '../hud/portrait';
import { Texts } from '../i18n/texts';
import { modalKeys } from '../modal';

/**
 * People talk, one line at a time (REQ-STO-005). Briefings and the hub use the same one. Modal,
 * and covers the whole screen. It only shows what it is given and says how it was closed, and
 * whoever shows it takes it away then. Each time it opens it starts at the first line
 * (AC-STO-005.2). The focus goes back to where it came from.
 *
 * Every line, speaker and label of the button lies in the same place as the others, with only
 * the current one visible. So the place is as large as the largest, and nothing moves from one
 * line to the next.
 */
@Component({
  selector: 'app-conversation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portrait],
  host: {
    // A press beside the buttons would take the focus from them.
    '(mousedown)': '$event.preventDefault()',
    '(contextmenu)': '$event.preventDefault()',
  },
  template: `
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="conversation-speaker"
      aria-describedby="conversation-text"
    >
      <!-- A new line is read out, with who speaks. -->
      <div #speech class="speech" aria-live="polite" aria-atomic="true">
        <app-portrait aria-hidden="true" [who]="line().who" />
        <div class="stack speaker" data-testid="conversation-speaker">
          @for (other of lines(); track $index) {
            <p aria-hidden="true">
              <b>{{ name(other.who) }}</b> <span>{{ role(other) }}</span>
            </p>
          }
          <p class="current" id="conversation-speaker">
            <b>{{ name(line().who) }}</b> <span>{{ role(line()) }}</span>
          </p>
        </div>
        <div class="stack text" data-testid="conversation-text">
          @for (other of lines(); track $index) {
            <p aria-hidden="true">{{ texts.text(other.key) }}</p>
          }
          <p class="current" id="conversation-text">{{ texts.text(line().key) }}</p>
        </div>
      </div>
      <div class="bar">
        <span class="count" data-testid="conversation-count">
          {{
            texts.text('conversation.count', {
              line: texts.number(index() + 1),
              lines: texts.number(lines().length),
            })
          }}
        </span>
        <button type="button" class="button" data-testid="conversation-leave" (click)="left.emit()">
          {{ texts.text('conversation.leave') }}
        </button>
        <button
          #nextButton
          type="button"
          class="button primary stack"
          data-testid="conversation-next"
          (click)="goOn()"
        >
          <span [class.current]="!last()" [attr.aria-hidden]="last() || null">{{
            texts.text('conversation.next')
          }}</span>
          <span [class.current]="last()" [attr.aria-hidden]="!last() || null">{{ action() }}</span>
        </button>
      </div>
    </section>
  `,
  styles: `
    /* Covers the whole screen, so that nothing under it can be pressed. */
    :host {
      position: fixed;
      inset: 0;
      z-index: var(--layer-dialog);
      display: grid;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      padding-top: var(--safe-top);
      background: var(--ui-cover);
      pointer-events: auto;
      /* A finger dragged over it must not pan the page. */
      touch-action: none;
      /* A long press must not select its text. */
      user-select: none;
      -webkit-touch-callout: none;
    }

    /* At the bottom of the screen, clear of the notch and the system bars. */
    section {
      align-self: end;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: 100%;
      padding: 1rem max(0.875rem, var(--safe-right), 50vw - 30rem)
        calc(0.75rem + var(--safe-bottom)) max(0.875rem, var(--safe-left), 50vw - 30rem);
      border-top: 3px solid var(--ui-accent);
      background: var(--ui-dialog);
      color: var(--ui-text);
    }

    /* A line that is too high for the screen scrolls, above the buttons. */
    .speech {
      display: grid;
      grid-template-columns: clamp(5.25rem, 15vw, 9.375rem) minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      gap: 0.5rem 1.125rem;
      min-height: 0;
      overflow-y: auto;
      /* Room for a line that is a part of a pixel too high, or it would scroll already. */
      padding: 1px 0;
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    app-portrait {
      grid-area: 1 / 1 / 3 / 2;
      align-self: start;
    }

    .stack {
      display: grid;
    }

    .stack > * {
      grid-area: 1 / 1;
      visibility: hidden;
    }

    .stack > .current {
      visibility: visible;
    }

    p {
      margin: 0;
    }

    .speaker {
      line-height: 1.375rem;
    }

    .speaker b {
      display: block;
      font-size: 1.125rem;
    }

    .speaker span {
      display: block;
      font-size: 0.875rem;
      opacity: 0.8;
    }

    .text {
      align-content: start;
      font-size: 1.0625rem;
      line-height: 1.5rem;
    }

    /* A phone held upright has no room for the text beside the portrait. */
    @media (orientation: portrait) and (max-width: 40rem) {
      .speaker {
        align-self: center;
      }

      app-portrait {
        grid-area: 1 / 1;
      }

      .text {
        grid-column: 1 / -1;
      }
    }

    .bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    /* Both labels are one over the other, so that the button is as wide as the longer one. */
    button.stack {
      place-items: center;
    }

    .count {
      margin-right: auto;
      font-size: 0.875rem;
      opacity: 0.8;
    }
  `,
})
export class Conversation {
  protected readonly texts = inject(Texts);
  readonly lines = input.required<readonly Line[]>();
  /** What the button says on the last line, such as "Start mission" or "Done". */
  readonly action = input.required<string>();
  /** Whether mission 6 is won, which changes what the player is (D-32.16). */
  readonly sixthWon = input(false);
  /** It was read to the end, and the last button was pressed. */
  readonly finished = output();
  /** It was left before that. */
  readonly left = output();

  protected readonly name = (who: PersonId) => personName(who, this.texts);
  protected readonly role = (line: Line) =>
    this.texts.text(roleKeyOf(line, { sixthWon: this.sixthWon() }));
  /** Which line is shown. The first again when the lines change (AC-STO-005.2). */
  protected readonly index = linkedSignal<readonly Line[], number>({
    source: () => this.lines(),
    computation: () => 0,
  });
  protected readonly line = computed(() => this.lines()[this.index()] as Line);
  protected readonly last = computed(() => this.index() === this.lines().length - 1);
  private readonly speech = viewChild.required<ElementRef<HTMLElement>>('speech');
  private readonly nextButton = viewChild.required<ElementRef<HTMLButtonElement>>('nextButton');

  constructor() {
    // So that Enter and the space bar go on.
    afterNextRender(() => this.nextButton().nativeElement.focus());
    modalKeys(() => this.left.emit());
  }

  protected goOn(): void {
    if (this.last()) {
      this.finished.emit();
      return;
    }
    this.speech().nativeElement.scrollTop = 0;
    // A click doesn't move the focus, and on Leave the next Enter would leave.
    this.nextButton().nativeElement.focus();
    this.index.update((index) => index + 1);
  }
}
