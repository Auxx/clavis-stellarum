import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import type { PuzzleSize } from '../../../game/campaign/visit';
import {
  createImplantTuning,
  type ImplantTuning,
  roundSignal,
  tapImplant,
} from '../../../game/puzzles/implant-tuning';
import { VALUES } from '../../../game/values';
import { Texts } from '../../i18n/texts';
import { Sounds } from '../../sound/sounds';
import { moveOverTiles } from './tile-keys';

/** Each implant has a shape of its own, so that the signal isn't told by its place alone. */
const SHAPES = [
  { name: 'triangle', icon: 'M12 2l10 18H2z' },
  { name: 'square', icon: 'M4 4h16v16H4z' },
  { name: 'circle', icon: 'M12 2a10 10 0 1 0 .01 0z' },
  { name: 'cross', icon: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z' },
  // Only in the medium size.
  { name: 'bars', icon: 'M2 5h20v5H2zM2 14h20v5H2z' },
  { name: 'bolt', icon: 'M13 1L4 14h6l-1 9 10-13h-7z' },
] as const;

/** Each implant has a tone of its own, in the same order (AC-SND-001.5). */
const TONES = ['implant1', 'implant2', 'implant3', 'implant4', 'implant5', 'implant6'] as const;

/** In milliseconds: how long a pulse is lit, and from one pulse to the next. */
const LIT = 480;
const PULSE = 680;
/** Before the signal is shown: at the start, after a round, and after a mistake. */
const BEFORE = { start: 700, roundDone: 900, mistake: 1000 } as const;
/** How long an implant shows whether it was the right one. */
const ANSWER = { good: 220, bad: 600 } as const;

/** Implant tuning, which is played until it says how it ended (REQ-HUB-008). */
@Component({
  selector: 'app-implant-tuning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'keys($event)' },
  template: `
    <div class="info">
      <span>{{ roundText() }}</span>
      <span role="status" data-testid="tuning-status">
        {{ status() }}
      </span>
      <span class="spoken" role="status" data-testid="spoken-signal">{{ spokenSignal() }}</span>
      <span class="pips" role="img" [attr.aria-label]="mistakesText()">
        @for (mistake of pips(); track $index) {
          <i [class.on]="mistake"></i>
        }
      </span>
    </div>
    <div class="board">
      <div class="tiles" [style.--columns]="tuning().width" [style.--rows]="tuning().height">
        @for (implant of implants(); track $index) {
          <!-- Not disabled while the signal is shown, or the keyboard would lose its place. -->
          <button
            type="button"
            [class]="implant.look"
            [disabled]="phase() === 'over'"
            [attr.aria-disabled]="phase() === 'watch'"
            [attr.data-testid]="'implant-' + $index"
            data-sound="none"
            [attr.aria-label]="implant.label"
            (click)="press($index)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="implant.icon" /></svg>
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './game.css',
  styles: `
    .tiles {
      gap: 12px;
      grid-template-columns: repeat(var(--columns), 1fr);
      width: min(var(--full), var(--room) * var(--columns) / var(--rows), 18.75rem);
    }

    .tiles button {
      border-radius: 22%;
      background: #343b47;
      box-shadow: inset 0 0 0 3px #535d6d;
    }

    svg {
      display: block;
      width: 52%;
      margin: auto;
      fill: currentColor;
    }

    .tiles :is(.lit, .good, .bad) {
      color: var(--ui-dark);
    }

    .tiles .lit {
      background: var(--ui-goal);
      box-shadow: 0 0 24px rgb(255 210 77 / 55%);
    }

    .tiles .good {
      background: var(--ui-done);
    }

    .tiles .bad {
      background: var(--bad);
    }
  `,
})
export class ImplantTuningGame implements OnInit {
  private readonly texts = inject(Texts);
  private readonly sounds = inject(Sounds);
  readonly seed = input.required<number>();
  readonly size = input.required<PuzzleSize>();
  /** Whether it was won. */
  readonly finished = output<boolean>();

  /** The taps change it, and are counted so that what is shown follows. */
  private readonly puzzle = computed(() =>
    createImplantTuning(this.seed(), VALUES.puzzles.implantTuning.sizes[this.size()]),
  );
  private readonly taps = signal(0);
  protected readonly tuning = computed<ImplantTuning>(
    () => {
      this.taps();
      return this.puzzle();
    },
    { equal: () => false },
  );
  protected readonly phase = signal<'watch' | 'repeat' | 'over'>('watch');
  private readonly afterMistake = signal(false);
  /** The implant that stands out now. */
  private readonly shown = signal<{ implant: number; look: 'lit' | 'good' | 'bad' } | null>(null);
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  protected readonly implants = computed(() => {
    const { width, height } = this.tuning();
    const shown = this.shown();
    return SHAPES.slice(0, width * height).map(({ name, icon }, at) => ({
      icon,
      label: this.texts.text(`hub.game.implantTuning.${name}`),
      look: shown?.implant === at ? shown.look : '',
    }));
  });
  protected readonly roundText = computed(() => {
    const { round, rounds } = this.tuning();
    return this.texts.text('hub.game.implantTuning.round', {
      round: this.texts.number(round + 1),
      rounds: this.texts.number(rounds),
    });
  });
  protected readonly status = computed(() => {
    const tuning = this.tuning();
    if (this.phase() === 'over') return this.texts.text('hub.game.implantTuning.finished');
    if (this.phase() === 'watch') {
      return this.texts.text(
        `hub.game.implantTuning.${this.afterMistake() ? 'watchAgain' : 'watch'}`,
      );
    }
    return this.texts.text('hub.game.implantTuning.yourTurn', {
      entered: this.texts.number(tuning.entered),
      pulses: this.texts.number(roundSignal(tuning).length),
    });
  });
  /** Whether the signal was shown, or begins to be, and nothing was pressed since. */
  private readonly signalled = signal(false);
  /**
   * The signal for who can't see it. It comes with the first pulse, because a screen reader only
   * notices what changes, and stays until the first press, because reading it takes longer.
   */
  protected readonly spokenSignal = computed(() => {
    if (!this.signalled()) return '';
    const labels = this.implants().map(({ label }) => label);
    const names = roundSignal(this.tuning()).map((implant) => labels[implant] ?? '');
    return this.texts.text('hub.game.implantTuning.signal', { implants: this.texts.list(names) });
  });
  protected readonly pips = computed(() =>
    Array.from(
      { length: VALUES.puzzles.implantTuning.mistakesToLose },
      (_, at) => at < this.tuning().mistakes,
    ),
  );
  protected readonly mistakesText = computed(() =>
    this.texts.text('hub.game.implantTuning.mistakes', {
      mistakes: this.texts.number(this.tuning().mistakes),
      most: this.texts.number(VALUES.puzzles.implantTuning.mistakesToLose),
    }),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimers());
  }

  ngOnInit(): void {
    this.showSignal(BEFORE.start);
  }

  protected press(implant: number): void {
    if (this.phase() !== 'repeat') return;
    const outcome = tapImplant(this.puzzle(), implant);
    if (outcome === 'notAllowed') return;
    this.taps.update((taps) => taps + 1);
    const wrong = outcome === 'mistake' || outcome === 'lost';
    this.signalled.set(false);
    this.stopTimers();
    this.light(implant, wrong ? 'bad' : 'good', wrong ? ANSWER.bad : ANSWER.good);
    if (outcome === 'won' || outcome === 'lost') {
      this.phase.set('over');
      this.finished.emit(outcome === 'won');
    } else if (outcome !== 'right') {
      this.afterMistake.set(wrong);
      this.showSignal(BEFORE[outcome]);
    }
  }

  protected keys(event: KeyboardEvent): void {
    moveOverTiles(event, this.tuning().width);
  }

  /** Shows the signal of this round after a moment, and then lets the player repeat it. */
  private showSignal(delay: number): void {
    this.phase.set('watch');
    const pulses = roundSignal(this.puzzle());
    this.later(delay, () => this.signalled.set(true));
    pulses.forEach((implant, at) => {
      this.later(delay + at * PULSE, () => this.light(implant, 'lit', LIT));
    });
    this.later(delay + pulses.length * PULSE, () => this.phase.set('repeat'));
  }

  private light(implant: number, look: 'lit' | 'good' | 'bad', duration: number): void {
    const tone = look === 'bad' ? 'refused' : TONES[implant];
    if (tone) this.sounds.play(tone);
    this.shown.set({ implant, look });
    this.later(duration, () => this.shown.set(null));
  }

  private later(delay: number, act: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      act();
    }, delay);
    this.timers.add(timer);
  }

  private stopTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }
}
