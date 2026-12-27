import {
  afterNextRender,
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
import type { Statement, StatementLine } from '../../game/story/statement';
import { formatTime, PRESS_DELAY_MS } from './result-screen';
import { Texts } from '../i18n/texts';

/** An amount with a real minus sign, which is as wide as the digits beside it. */
function formatCredits(amount: number, texts: Texts): string {
  return amount < 0 ? `−${texts.number(-amount)}` : texts.number(amount);
}

/** What a line of the bill is for, such as "Air, 8 minutes". */
function chargeText(line: StatementLine, texts: Texts): string {
  return 'count' in line
    ? texts.count(`charges.${line.charge}`, line.count)
    : texts.text(`charges.${line.charge}`);
}

/**
 * The bill at the end of a story mission that was won, in place of the plain result
 * (REQ-STO-004), as in the prototype. It has no rating and no target (AC-STO-004.5). It only
 * shows what it is given and says when the player goes on.
 */
@Component({
  selector: 'app-statement-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <section
      #dialog
      role="dialog"
      tabindex="-1"
      aria-modal="true"
      aria-labelledby="statement-title"
      data-testid="statement"
    >
      <!-- Can be reached with the keyboard, to scroll it where the screen is too low. -->
      <div class="scroll" tabindex="0" role="group" aria-labelledby="statement-title">
        <div class="paper">
          <h2 id="statement-title">{{ texts.text('statement.title') }}</h2>
          <p>{{ texts.text('statement.account', { mission: mission() }) }}</p>
          <dl class="bill">
            <div data-testid="statement-old">
              <dt>
                {{
                  texts.text(
                    statement().mission === 'arrivalFee'
                      ? 'statement.balanceFromEarth'
                      : 'statement.balance'
                  )
                }}
              </dt>
              <dd>{{ oldBalance() }}</dd>
            </div>
            @for (line of lines(); track $index) {
              <div data-testid="statement-line" [class.pay]="line.pay">
                <dt>{{ line.text }}</dt>
                <dd>{{ line.amount }}</dd>
              </div>
            }
            <div class="sum" data-testid="statement-sum">
              <dt>{{ texts.text('statement.youOwe') }}</dt>
              <dd>{{ newBalance() }}</dd>
            </div>
          </dl>
          <dl class="counts">
            <div>
              <dt>{{ texts.text('statement.timeTaken') }}</dt>
              <dd data-testid="statement-time">{{ time() }}</dd>
            </div>
            <div>
              <dt>{{ texts.text('statement.unitsLost') }}</dt>
              <dd data-testid="statement-lost">{{ texts.number(statement().unitsLost) }}</dd>
            </div>
            <div>
              <dt>{{ texts.text('statement.enemiesDestroyed') }}</dt>
              <dd data-testid="statement-destroyed">
                {{ texts.number(statement().enemiesDestroyed) }}
              </dd>
            </div>
          </dl>
          <p>{{ texts.text('statement.thanks') }}</p>
        </div>
      </div>
      <button
        type="button"
        class="button primary"
        data-testid="statement-done"
        [disabled]="!ready()"
        (click)="done.emit()"
      >
        {{ texts.text('statement.continue') }}
      </button>
    </section>
  `,
  styles: `
    /* Covers the whole screen, so that nothing under it can be pressed. */
    :host {
      position: fixed;
      inset: 0;
      display: grid;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      place-items: center;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      background: var(--ui-cover);
      pointer-events: auto;
      /* A long press must not select its text. */
      user-select: none;
      -webkit-touch-callout: none;
    }

    section {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: min(22rem, 100%);
      max-height: 100%;
      padding: 0.5rem;
      /* It only has the focus so that it is read out, and takes no keys. */
      outline: none;
    }

    /* A bill that is too high for the screen scrolls, above the button. */
    .scroll {
      min-height: 0;
      overflow-y: auto;
      /* The page's own touch-action doesn't let a finger move it. */
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    /* Paper, but no brighter than the interface may be (D-35.1), with a torn lower edge. */
    .paper {
      padding: 1rem 1.25rem 1.75rem;
      background: #e9e4d8;
      color: #2a2320;
      font-size: 0.9375rem;
      line-height: 1.35;
      clip-path: polygon(
        0 0,
        100% 0,
        100% calc(100% - 9px),
        95% 100%,
        90% calc(100% - 9px),
        85% 100%,
        80% calc(100% - 9px),
        75% 100%,
        70% calc(100% - 9px),
        65% 100%,
        60% calc(100% - 9px),
        55% 100%,
        50% calc(100% - 9px),
        45% 100%,
        40% calc(100% - 9px),
        35% 100%,
        30% calc(100% - 9px),
        25% 100%,
        20% calc(100% - 9px),
        15% 100%,
        10% calc(100% - 9px),
        5% 100%,
        0 calc(100% - 9px)
      );
    }

    h2 {
      margin: 0;
      font-size: 1.375rem;
    }

    p {
      margin: 0.25rem 0 0;
    }

    dl {
      margin: 0.75rem 0 0;
    }

    dl div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
    }

    .bill div {
      padding: 0.25rem 0;
      border-top: 1px solid #cfc5b4;
    }

    dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .bill .pay {
      color: #245c9c;
      font-weight: 700;
    }

    .bill .sum {
      border-top: 3px solid #2a2320;
      font-size: 1.25rem;
      font-weight: 700;
    }

    .counts {
      font-size: 0.8125rem;
    }

    .counts + p {
      margin-top: 0.75rem;
    }

    button {
      flex-shrink: 0;
    }
  `,
})
export class StatementScreen {
  protected readonly texts = inject(Texts);
  readonly statement = input.required<Statement>();
  /** The player has seen it, and goes on. */
  readonly done = output();

  protected readonly mission = computed(() => this.texts.text(`${this.statement().mission}.name`));
  protected readonly oldBalance = computed(() =>
    formatCredits(this.statement().oldBalance, this.texts),
  );
  protected readonly newBalance = computed(() =>
    formatCredits(this.statement().newBalance, this.texts),
  );
  protected readonly lines = computed(() =>
    this.statement().lines.map((line) => ({
      text: chargeText(line, this.texts),
      amount: formatCredits(line.amount, this.texts),
      // A bonus among the charges is taken off too, but doesn't look like the pay.
      pay: 'charge' in line && line.charge === 'pay',
    })),
  );
  protected readonly time = computed(() => formatTime(this.statement().seconds));
  /** Whether the button can be pressed yet. */
  protected readonly ready = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  constructor() {
    // It comes in the middle of play. A button with the focus would take the next key.
    afterNextRender(() => this.dialog().nativeElement.focus());
    const timer = setTimeout(() => this.ready.set(true), PRESS_DELAY_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
