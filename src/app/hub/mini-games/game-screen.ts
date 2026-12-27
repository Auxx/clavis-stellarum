import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Boost, MiniGame, PuzzleSize } from '../../../game/campaign/visit';
import { pressedTooSoon } from '../../hud/settle';
import { Texts } from '../../i18n/texts';
import { modalKeys } from '../../modal';
import { boostOf } from './boost';
import { GridReroutingGame } from './grid-rerouting';
import { ImplantTuningGame } from './implant-tuning';
import { SupplyHackGame } from './supply-hack';

const TICK = 'm5 12 5 5 9-10';
const CROSS = 'M6 6l12 12M18 6 6 18';

/**
 * A mini game from its start to what came of it, in a modal dialog like the others in the hub.
 * Leaving it before the end asks first (AC-HUB-008.4).
 */
@Component({
  selector: 'app-game-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GridReroutingGame, ImplantTuningGame, SupplyHackGame],
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <section #dialog role="dialog" aria-modal="true" aria-labelledby="game-title" tabindex="-1">
      <header>
        <h2 id="game-title">{{ texts.text(name()) }}</h2>
      </header>
      <div class="body">
        @switch (game()) {
          @case ('supplyHack') {
            <app-supply-hack [seed]="seed()" [size]="size()" (finished)="end($event)" />
          }
          @case ('implantTuning') {
            <app-implant-tuning [seed]="seed()" [size]="size()" (finished)="end($event)" />
          }
          @case ('gridRerouting') {
            <app-grid-rerouting [seed]="seed()" [size]="size()" (finished)="end($event)" />
          }
        }
        <!-- Always there, so that a screen reader notices what comes into it. -->
        <div class="result" role="status" data-testid="game-result">
          @if (result(); as result) {
            <div class="end" [class.won]="result.won">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="result.icon" /></svg>
              <span>
                <b>{{ result.title }}</b> {{ result.text }}
              </span>
            </div>
          }
        </div>
      </div>
      <footer>
        @if (result()) {
          <button
            type="button"
            class="button primary"
            data-testid="game-close"
            (click)="left.emit()"
          >
            {{ texts.text('hub.game.backToCity') }}
          </button>
        } @else if (asking()) {
          <p id="game-sure">{{ texts.text('hub.game.sure') }}</p>
          <button
            #stay
            type="button"
            class="button"
            aria-describedby="game-sure"
            data-testid="game-stay"
            (click)="stayHere()"
          >
            {{ texts.text('hub.game.goOn') }}
          </button>
          <button
            type="button"
            class="button primary"
            data-testid="game-leave"
            (click)="giveUp($event)"
          >
            {{ texts.text('hub.game.giveUp') }}
          </button>
        } @else {
          <button type="button" class="button" data-testid="game-give-up" (click)="ask()">
            {{ texts.text('hub.game.giveUp') }}
          </button>
        }
      </footer>
    </section>
  `,
  styleUrls: ['../choice-dialog.css', './game-screen.css'],
})
export class GameScreen {
  protected readonly texts = inject(Texts);
  readonly game = input.required<MiniGame>();
  /** The same seed makes the same puzzle. */
  readonly seed = input.required<number>();
  readonly size = input.required<PuzzleSize>();
  /** What winning it gives. */
  readonly boost = input.required<Boost>();
  /** It is won, while what came of it is still to be read. */
  readonly won = output();
  /** The player goes back to the city, after the end or by giving up. */
  readonly left = output();

  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly stay = viewChild<ElementRef<HTMLElement>>('stay');
  /** Whether it was won, once it is over. */
  private readonly outcome = signal<boolean | undefined>(undefined);
  /** Whether the player is asked about giving up. */
  protected readonly asking = signal(false);
  /** When that question appeared. */
  private askedMs = 0;
  /** What had the focus before that. */
  private focused: Element | null = null;

  protected readonly name = computed(() => `hub.game.${this.game()}.name` as const);
  protected readonly result = computed(() => {
    const won = this.outcome();
    if (won === undefined) return undefined;
    const game = this.game();
    return {
      won,
      icon: won ? TICK : CROSS,
      title: this.texts.text(won ? 'hub.game.won' : `hub.game.${game}.lost`),
      text: won ? boostOf(game, this.boost(), this.texts) : this.texts.text('hub.game.lost'),
    };
  });

  constructor() {
    modalKeys(() => {
      if (this.outcome() !== undefined) this.left.emit();
      else if (this.asking()) this.stayHere();
      else this.ask();
    });
    this.focusOn(() => this.dialog().nativeElement);
  }

  protected end(won: boolean): void {
    this.outcome.set(won);
    if (won) this.won.emit();
    // Not on the button, which the next press of a fast player would hit unread.
    this.focusOn(() => this.dialog().nativeElement);
  }

  protected ask(): void {
    this.focused = document.activeElement;
    this.askedMs = performance.now();
    this.asking.set(true);
    this.focusOn(() => this.stay()?.nativeElement);
  }

  protected stayHere(): void {
    this.asking.set(false);
    this.focusOn(() =>
      this.focused instanceof HTMLElement && this.focused.isConnected
        ? this.focused
        : this.dialog().nativeElement,
    );
  }

  /** The second press of a double one on the button that asked does nothing (AC-APP-003.7). */
  protected giveUp(event: Event): void {
    if (!pressedTooSoon(event, this.askedMs)) this.left.emit();
  }

  private focusOn(target: () => HTMLElement | undefined): void {
    afterNextRender(() => target()?.focus({ preventScroll: true }), { injector: this.injector });
  }
}
