import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Boost, MiniGame, PuzzleSize, Visit } from '../../../game/campaign/visit';
import { VALUES } from '../../../game/values';
import { Texts } from '../../i18n/texts';
import { ChoiceCard } from '../choice-card';
import { ChoiceDialog } from '../choice-dialog';
import { boostOf } from './boost';
import { GameScreen } from './game-screen';

const ICONS: Readonly<Record<MiniGame, string>> = {
  supplyHack: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  implantTuning: 'M3 12h4l2-6 4 12 3-8 1 2h4',
  gridRerouting: 'M13 2 5 14h6l-1 8 9-13h-7z',
};

type Stage =
  | { kind: 'list' }
  /** `starting` while the attempt is saved. */
  | { kind: 'rules'; game: MiniGame; starting: boolean }
  | { kind: 'game'; game: MiniGame; seed: number }
  /** After the one attempt of this visit. */
  | { kind: 'played'; game: MiniGame; won: boolean };

/**
 * The mini game of this visit (REQ-HUB-008): the choice where more than one is open, how it is
 * played, the game itself, and later what came of it.
 */
@Component({
  selector: 'app-game-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChoiceCard, ChoiceDialog, GameScreen],
  template: `
    @let now = stage();
    @switch (now.kind) {
      @case ('list') {
        <app-choice-dialog
          [heading]="texts.text('hub.game.title')"
          [lead]="texts.text('hub.game.lead')"
          [cancel]="texts.text('hub.choice.cancel')"
          [confirm]="texts.text('hub.game.continue')"
          [ready]="picked() !== null"
          (confirmed)="toRules()"
          (left)="left.emit()"
        >
          <div class="cards">
            @for (card of cards(); track card.id) {
              <app-choice-card
                [testId]="'game-' + card.id"
                [picked]="picked() === card.id"
                (chosen)="picked.set(card.id)"
              >
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path [attr.d]="card.icon" />
                </svg>
                <b>{{ card.name }}</b>
                <span class="boost">{{ card.boost }}</span>
              </app-choice-card>
            }
          </div>
        </app-choice-dialog>
      }
      @case ('rules') {
        <app-choice-dialog
          class="narrow"
          [heading]="texts.text(nameOf(now.game))"
          [cancel]="texts.text('hub.game.notNow')"
          [confirm]="texts.text('hub.game.start')"
          [ready]="!now.starting"
          (confirmed)="begin(now.game)"
          (left)="leaveRules(now.starting)"
        >
          <p>{{ rulesOf(now.game) }}</p>
          @if (now.game === 'gridRerouting' && burnt()) {
            <p>{{ texts.text('hub.game.gridRerouting.howBurnt') }}</p>
          }
          <h3>{{ texts.text('hub.game.ifYouWin') }}</h3>
          <p data-testid="game-boost">{{ boost(now.game) }}</p>
          <p class="attempt">{{ texts.text('hub.game.oneAttempt') }}</p>
        </app-choice-dialog>
      }
      @case ('game') {
        <app-game-screen
          [game]="now.game"
          [seed]="now.seed"
          [size]="size()"
          [boost]="boosts()[now.game]"
          (won)="won.emit()"
          (left)="left.emit()"
        />
      }
      @case ('played') {
        <app-choice-dialog
          class="narrow"
          [heading]="texts.text(nameOf(now.game))"
          [confirm]="texts.text('hub.game.backToCity')"
          (confirmed)="left.emit()"
          (left)="left.emit()"
        >
          <h3>{{ texts.text(now.won ? 'hub.game.won' : 'hub.visit.noBoost') }}</h3>
          <p>{{ now.won ? boost(now.game) : texts.text('hub.game.lost') }}</p>
          <p class="attempt">{{ texts.text('hub.game.again') }}</p>
        </app-choice-dialog>
      }
    }
  `,
  styleUrl: '../choice-cards.css',
  styles: `
    .narrow {
      --width: 32rem;
    }

    p {
      margin: 0;
      line-height: 1.45;
    }

    h3 {
      margin: 0.75rem 0 0.125rem;
      font-size: 1rem;
      line-height: 1.4;
    }

    h3:first-child {
      margin-top: 0;
    }

    .attempt {
      margin-top: 0.75rem;
    }

    .attempt,
    .boost {
      color: rgb(var(--ui-light) / 80%);
    }

    .icon {
      width: 34px;
      height: 34px;
      color: var(--ui-goal);
      stroke-width: 1.75;
    }

    /* On a small screen the icon is beside the text. */
    @media (max-width: 35rem), (max-height: 30rem) {
      .cards {
        --card-padding: 0.75rem 0.75rem 0.75rem 3.75rem;
      }

      .icon {
        position: absolute;
        top: 0.875rem;
        left: 0.875rem;
      }
    }
  `,
})
export class GameDialog {
  protected readonly texts = inject(Texts);
  /** What can still be played in this visit. */
  readonly offered = input.required<readonly MiniGame[]>();
  /** The game whose building was pressed, or null for whichever is open. */
  readonly wanted = input.required<MiniGame | null>();
  /** What was played in this visit. */
  readonly played = input.required<Visit['miniGame']>();
  /** What winning each gives, which an upgraded building makes stronger (AC-HUB-010.3). */
  readonly boosts = input.required<Readonly<Record<MiniGame, Boost>>>();
  /** How large the puzzle of this visit is (AC-HUB-008.5). */
  readonly size = input.required<PuzzleSize>();
  /** Uses the one attempt, and says once it is saved whether the game can begin. */
  readonly start = input.required<(game: MiniGame) => Promise<boolean>>();
  readonly won = output();
  readonly left = output();

  protected readonly picked = signal<MiniGame | null>(null);
  /** Where the player went from the first one. The inputs change while a game starts. */
  private readonly reached = signal<Stage | undefined>(undefined);
  protected readonly stage = computed((): Stage => {
    const reached = this.reached();
    if (reached) return reached;
    const played = this.played();
    if (played) return { kind: 'played', ...played };
    const offered = this.offered();
    const wanted = this.wanted();
    const game = wanted && offered.includes(wanted) ? wanted : offered[0];
    return game && (game === wanted || offered.length === 1)
      ? { kind: 'rules', game, starting: false }
      : { kind: 'list' };
  });

  protected readonly cards = computed(() =>
    this.offered().map((id) => ({
      id,
      icon: ICONS[id],
      name: this.texts.text(this.nameOf(id)),
      boost: this.boost(id),
    })),
  );

  /** Whether the grid of this visit has burnt-out tiles. */
  protected readonly burnt = computed(
    () => VALUES.puzzles.gridRerouting.sizes[this.size()].burnt > 0,
  );

  protected nameOf(game: MiniGame) {
    return `hub.game.${game}.name` as const;
  }

  protected boost(game: MiniGame): string {
    return boostOf(game, this.boosts()[game], this.texts);
  }

  protected rulesOf(game: MiniGame): string {
    const { supplyHack, implantTuning, gridRerouting } = VALUES.puzzles;
    const number = (n: number) => this.texts.number(n);
    switch (game) {
      case 'supplyHack':
        return this.texts.text('hub.game.supplyHack.how', {
          traps: number(supplyHack.trapsToLose),
        });
      case 'implantTuning':
        return this.texts.text('hub.game.implantTuning.how', {
          rounds: number(implantTuning.sizes[this.size()].rounds),
          mistakes: number(implantTuning.mistakesToLose),
        });
      case 'gridRerouting':
        return this.texts.text('hub.game.gridRerouting.how', {
          systems: number(gridRerouting.sizes[this.size()].systems),
          seconds: number(gridRerouting.sizes[this.size()].time),
        });
    }
  }

  protected toRules(): void {
    const game = this.picked();
    if (game) this.reached.set({ kind: 'rules', game, starting: false });
  }

  /** The game only shows once the attempt is saved (AC-HUB-008.4). */
  protected async begin(game: MiniGame): Promise<void> {
    this.reached.set({ kind: 'rules', game, starting: true });
    if (await this.start()(game)) {
      this.reached.set({ kind: 'game', game, seed: Math.floor(Math.random() * 2 ** 32) });
    } else this.left.emit();
  }

  /** Not while the attempt is saved, which would be lost without a game. */
  protected leaveRules(starting: boolean): void {
    if (!starting) this.left.emit();
  }
}
