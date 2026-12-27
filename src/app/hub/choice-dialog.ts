import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { pressedTooSoon } from '../hud/settle';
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
        @if (cancel(); as text) {
          <button type="button" class="button" data-testid="choice-cancel" (click)="left.emit()">
            {{ text }}
          </button>
        }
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
          (click)="press($event)"
        >
          {{ confirm() }}
        </button>
      </footer>
    </section>
  `,
  styleUrl: './choice-dialog.css',
})
export class ChoiceDialog {
  readonly heading = input.required<string>();
  readonly lead = input<string>();
  /** What stands beside the buttons. */
  readonly note = input<string>();
  /** What the buttons say. Without a text to cancel, there is only the one to confirm. */
  readonly cancel = input<string>();
  readonly confirm = input.required<string>();
  /** What a third button between them says. Without it there is none. */
  readonly other = input<string>();
  /** Whether there is something to confirm. */
  readonly ready = input(true);
  /**
   * Whether it asks if the player means the press that opened it. Then the second press of a double
   * one doesn't confirm (AC-APP-003.7).
   */
  readonly question = input(false);
  readonly confirmed = output();
  readonly otherChosen = output();
  /** With its button or Escape. Nothing was chosen. */
  readonly left = output();

  /** When it appeared. */
  private readonly shownMs = performance.now();
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  constructor() {
    modalKeys(() => this.left.emit());
    // A screen reader starts with the title.
    afterNextRender(() => this.dialog().nativeElement.focus());
  }

  protected press(event: Event): void {
    if (this.question() && pressedTooSoon(event, this.shownMs)) return;
    this.confirmed.emit();
  }
}
