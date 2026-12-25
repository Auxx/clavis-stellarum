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
import { type MissionResult, resultTime } from '../../game/mission-result';
import type { Line, TutorialMission } from '../../game/story/dialogue';
import { personName } from '../hud/names';
import { Portrait } from '../hud/portrait';
import { Texts } from '../i18n/texts';

/** How long the buttons take no press, so that one meant for the battle does nothing. */
export const PRESS_DELAY_MS = 600;

/** The time as minutes and seconds, with hours only when there are some. */
export function formatTime(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${rest}`;
  return `${minutes}:${rest}`;
}

/**
 * Shown when the mission is over: the result, the time taken and the units lost and
 * destroyed (AC-MIS-003.3), with the choice to play again or to leave (AC-MIS-003.4). A lost
 * story mission also has what was said about it (AC-STO-004.6). A won one has a statement in
 * place of this. It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-result-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portrait],
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <section #dialog role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="result-title">
      <h2 id="result-title" data-testid="result-outcome" [class.lost]="result().outcome === 'lost'">
        {{ texts.text(result().outcome === 'won' ? 'result.won' : 'result.lost') }}
      </h2>
      @if (message(); as said) {
        <div class="message">
          <app-portrait aria-hidden="true" [who]="said.who" />
          <p>
            <b data-testid="result-speaker">{{ personName(said.who, texts) }}</b>
            <span data-testid="result-message">{{ texts.text(said.key) }}</span>
          </p>
        </div>
      }
      <dl>
        <dt>{{ texts.text('result.timeTaken') }}</dt>
        <dd data-testid="result-time">{{ time() }}</dd>
        <dt>{{ texts.text('result.unitsLost') }}</dt>
        <dd data-testid="result-lost">{{ texts.number(result().unitsLost) }}</dd>
        <dt>{{ texts.text('result.enemiesDestroyed') }}</dt>
        <dd data-testid="result-destroyed">{{ texts.number(result().enemiesDestroyed) }}</dd>
      </dl>
      <div class="choices">
        <button
          type="button"
          class="button primary"
          data-testid="result-again"
          [disabled]="!ready()"
          (click)="again.emit()"
        >
          {{ texts.text('result.playAgain') }}
        </button>
        <button
          type="button"
          class="button"
          data-testid="result-leave"
          [disabled]="!ready()"
          (click)="leave.emit()"
        >
          {{ leaveLabel() }}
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
      background: var(--ui-cover);
      pointer-events: auto;
    }

    section {
      box-sizing: border-box;
      display: grid;
      gap: 0.75rem;
      width: min(22rem, calc(100% - 1rem));
      max-height: 100%;
      overflow-y: auto;
      /* The page's own touch-action doesn't let a finger move it, where the screen is too low. */
      touch-action: pan-y;
      overscroll-behavior: contain;
      padding: 1rem;
      border-radius: 8px;
      background: var(--ui-dialog);
      color: var(--ui-text);
      font-size: 1rem;
      text-align: center;
      /* It only has the focus so that it is read out, and takes no keys. */
      outline: none;
    }

    h2 {
      margin: 0;
      color: #8fd48f;
      font-size: 1.5rem;
    }

    h2.lost {
      color: #ff6a4d;
    }

    .message {
      display: grid;
      grid-template-columns: 3.5rem minmax(0, 1fr);
      gap: 0.75rem;
      text-align: left;
    }

    .message p {
      margin: 0;
    }

    .message b {
      display: block;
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
  `,
})
export class ResultScreen {
  protected readonly texts = inject(Texts);
  readonly result = input.required<MissionResult>();
  /** The story mission this was, or nothing for a mission without a story. */
  readonly mission = input<TutorialMission>();
  /** What was said about losing it, if anything was. */
  readonly message = input<Line>();
  /** The player wants to play the mission again. */
  readonly again = output();
  /** The player wants to leave the mission. */
  readonly leave = output();

  protected readonly personName = personName;
  /** Where leaving leads in the campaign (AC-STO-001.3), which has no hub before mission 2. */
  protected readonly leaveLabel = computed(() => {
    const mission = this.mission();
    if (mission === undefined) return this.texts.text('result.startScreen');
    return this.texts.text(mission === 'arrivalFee' ? 'result.toBriefing' : 'result.toHub');
  });
  protected readonly time = computed(() => formatTime(resultTime(this.result())));
  /** Whether the buttons can be pressed yet. */
  protected readonly ready = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  constructor() {
    // It comes in the middle of play. A button with the focus would take the next key.
    afterNextRender(() => this.dialog().nativeElement.focus());
    const timer = setTimeout(() => this.ready.set(true), PRESS_DELAY_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
