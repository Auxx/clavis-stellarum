import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { type MissionResult, resultTime } from '../../game/mission-result';

/** The time as minutes and seconds, with hours only when there are some. */
function formatTime(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${rest}`;
  return `${minutes}:${rest}`;
}

/**
 * Shown when the mission is over: the result, the time taken and the units lost and
 * destroyed (AC-MIS-003.3), with the choice to play again or return to the start screen
 * (AC-MIS-003.4). It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-result-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <section role="dialog" aria-modal="true" aria-labelledby="result-title">
      <h2 id="result-title" data-testid="result-outcome" [class.lost]="result().outcome === 'lost'">
        {{ result().outcome === 'won' ? 'Mission won' : 'Mission lost' }}
      </h2>
      <dl>
        <dt>Time taken</dt>
        <dd data-testid="result-time">{{ time() }}</dd>
        <dt>Units lost</dt>
        <dd data-testid="result-lost">{{ result().unitsLost }}</dd>
        <dt>Enemy units destroyed</dt>
        <dd data-testid="result-destroyed">{{ result().enemiesDestroyed }}</dd>
      </dl>
      <div class="choices">
        <button #againButton type="button" data-testid="result-again" (click)="again.emit()">
          Play again
        </button>
        <button type="button" data-testid="result-leave" (click)="leave.emit()">
          Start screen
        </button>
      </div>
    </section>
  `,
  styles: `
    /* Covers the whole screen, so that nothing under it can be pressed. */
    :host {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      background: rgb(0 0 0 / 55%);
      pointer-events: auto;
    }

    section {
      box-sizing: border-box;
      display: grid;
      gap: 0.75rem;
      width: min(22rem, calc(100% - 1rem));
      max-height: 100%;
      overflow-y: auto;
      padding: 1rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 85%);
      color: #fff;
      font-size: 1rem;
      text-align: center;
    }

    h2 {
      margin: 0;
      color: #8fd48f;
      font-size: 1.5rem;
    }

    h2.lost {
      color: #ff6a4d;
    }

    dl {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.25rem 1rem;
      margin: 0;
      text-align: left;
      font-variant-numeric: tabular-nums;
    }

    dt,
    dd {
      margin: 0;
    }

    dd {
      font-weight: 700;
      text-align: right;
    }

    .choices {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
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
  `,
})
export class ResultScreen {
  readonly result = input.required<MissionResult>();
  /** The player wants to play the mission again. */
  readonly again = output();
  /** The player wants to go back to the start screen. */
  readonly leave = output();

  protected readonly time = computed(() => formatTime(resultTime(this.result())));
  private readonly againButton = viewChild.required<ElementRef<HTMLButtonElement>>('againButton');

  constructor() {
    afterNextRender(() => this.againButton().nativeElement.focus());
  }
}
