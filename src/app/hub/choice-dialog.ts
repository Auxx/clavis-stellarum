import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { modalKeys } from '../modal';

/**
 * The dialog of everything that is chosen in the hub (D-5.15): a title, what there is to choose
 * from, and a button to confirm. Modal, and covers the whole screen. On a narrow one it comes up
 * from the bottom. What is in it scrolls, and its buttons stay in sight. It only shows what it is
 * given, and whoever shows it takes it away once it was confirmed or left.
 */
@Component({
  selector: 'app-choice-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <section
      #dialog
      role="dialog"
      aria-modal="true"
      aria-labelledby="choice-title"
      [attr.aria-describedby]="lead() ? 'choice-lead' : null"
      tabindex="-1"
    >
      <header>
        <h2 id="choice-title">{{ heading() }}</h2>
        @if (lead(); as text) {
          <p id="choice-lead">{{ text }}</p>
        }
      </header>
      <div class="body" data-testid="choice-body"><ng-content /></div>
      <footer>
        @if (note(); as text) {
          <p>{{ text }}</p>
        }
        <button type="button" class="button" data-testid="choice-cancel" (click)="left.emit()">
          {{ cancel() }}
        </button>
        @if (other(); as text) {
          <button
            type="button"
            class="button"
            data-testid="choice-other"
            (click)="otherChosen.emit()"
          >
            {{ text }}
          </button>
        }
        <button
          type="button"
          class="button primary"
          data-testid="choice-confirm"
          [disabled]="!ready()"
          (click)="confirmed.emit()"
        >
          {{ confirm() }}
        </button>
      </footer>
    </section>
  `,
  styles: `
    /* Covers the whole screen, so that nothing under it can be pressed. */
    :host {
      --width: 47.5rem;
      position: fixed;
      inset: 0;
      z-index: var(--layer-dialog);
      display: grid;
      place-items: center;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      padding: calc(0.75rem + var(--safe-top)) calc(0.75rem + var(--safe-right))
        calc(0.75rem + var(--safe-bottom)) calc(0.75rem + var(--safe-left));
      background: var(--ui-cover);
      /* A finger dragged over it must not pan the page. */
      touch-action: none;
      user-select: none;
      -webkit-touch-callout: none;
    }

    section {
      display: flex;
      flex-direction: column;
      width: min(var(--width), 100%);
      max-height: 100%;
      border-radius: 10px;
      /* Darker than other dialogs, because there is more to read, and the city is bright. */
      background: rgb(20 24 31 / 96%);
      box-shadow: var(--ui-shadow);
      overflow: hidden;
    }

    /* It has the focus until Tab or a press gives it to a button. */
    section:focus {
      outline: none;
    }

    h2,
    p {
      margin: 0;
    }

    header {
      padding: 1rem 1.25rem 0.625rem;
    }

    h2 {
      font-size: 1.375rem;
      line-height: 1.2;
    }

    p {
      color: rgb(var(--ui-light) / 80%);
      line-height: 1.4;
    }

    header p {
      margin-top: 0.25rem;
    }

    .body {
      flex: 1;
      min-height: 0;
      padding: 0.25rem 1.25rem 0.5rem;
      overflow-y: auto;
      overscroll-behavior: contain;
      touch-action: pan-y;
    }

    .body:empty {
      padding: 0;
    }

    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: end;
      gap: 0.5rem;
      padding: 0.75rem 1.25rem 1rem;
    }

    footer p {
      flex: 1 1 12rem;
      font-size: 0.875rem;
    }

    @media (max-width: 35rem) {
      :host {
        place-items: end stretch;
        padding: calc(2rem + var(--safe-top)) 0 0;
      }

      section {
        width: auto;
        border-radius: 12px 12px 0 0;
      }

      header {
        padding: 0.875rem 1rem 0.5rem;
      }

      .body {
        padding: 0.25rem 1rem 0.5rem;
      }

      footer {
        padding: 0.625rem 1rem calc(0.875rem + var(--safe-bottom));
      }

      footer p {
        flex-basis: 100%;
      }

      footer .button {
        flex: 1;
      }
    }

    /* A phone held sideways. */
    @media (max-height: 30rem) {
      :host {
        padding-top: calc(0.375rem + var(--safe-top));
        padding-bottom: calc(0.375rem + var(--safe-bottom));
      }

      header {
        padding: 0.625rem 1rem 0.25rem;
      }

      p {
        font-size: 0.875rem;
      }

      .body {
        padding: 0.25rem 1rem;
      }

      footer {
        padding: 0.5rem 1rem 0.625rem;
      }
    }
  `,
})
export class ChoiceDialog {
  readonly heading = input.required<string>();
  readonly lead = input<string>();
  /** What stands beside the buttons. */
  readonly note = input<string>();
  /** What the buttons say. */
  readonly cancel = input.required<string>();
  readonly confirm = input.required<string>();
  /** What a third button between them says. Without it there is none. */
  readonly other = input<string>();
  /** Whether there is something to confirm. */
  readonly ready = input(true);
  readonly confirmed = output();
  readonly otherChosen = output();
  /** With its button or Escape. Nothing was chosen. */
  readonly left = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  constructor() {
    modalKeys(() => this.left.emit());
    // A screen reader starts with the title.
    afterNextRender(() => this.dialog().nativeElement.focus());
  }
}
