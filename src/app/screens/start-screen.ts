import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { LoadedSave } from '../campaign/save';

/** Opening the game, with the choices of REQ-SAV-002. It says what was chosen. */
@Component({
  selector: 'app-start-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <h1>Clavis Stellarum</h1>
      <!-- All at once when the save is loaded, so that no button moves under a finger. -->
      @if (saved(); as save) {
        @if (save.status === 'unreadable') {
          <p data-testid="save-unreadable">
            Your saved campaign can't be read. It may come from a newer version of the game.
          </p>
        }
        <!-- Cancel takes the place of the button that was pressed, so that a second press of a
             double one does no harm. -->
        @if (asking()) {
          <p id="new-question">
            Start a new campaign? It replaces your saved one when you win the first mission.
          </p>
          <button
            #cancelButton
            type="button"
            class="button"
            data-testid="new-cancel"
            aria-describedby="new-question"
            (click)="asking.set(false)"
          >
            Cancel
          </button>
          <button
            type="button"
            class="button primary"
            data-testid="new-confirm"
            aria-describedby="new-question"
            (click)="startedNew.emit()"
          >
            New campaign
          </button>
        } @else {
          @if (save.status === 'found') {
            <button
              type="button"
              class="button primary"
              data-testid="continue"
              (click)="resumed.emit()"
            >
              {{ next() ? 'Continue: ' + next() : 'Continue' }}
            </button>
          }
          <button
            type="button"
            class="button"
            [class.primary]="save.status !== 'found'"
            data-testid="new-campaign"
            (click)="startNew(save)"
          >
            New campaign
          </button>
          <button
            type="button"
            class="button"
            data-testid="practice-battle"
            (click)="practised.emit()"
          >
            Practice battle
          </button>
          @if (canFill) {
            <button type="button" class="button" data-testid="full-screen" (click)="toggleFull()">
              {{ full() ? 'Exit full screen' : 'Full screen' }}
            </button>
          }
        }
      }
    </main>
  `,
  host: { '(document:fullscreenchange)': 'full.set(isFull())' },
  styles: `
    :host {
      display: block;
      height: 100%;
    }
  `,
})
export class StartScreen {
  /** What is saved. Nothing until it is loaded, and then the choices show. */
  readonly saved = input.required<LoadedSave | undefined>();
  /** The name of the saved campaign's next mission. Nothing after the last one there is. */
  readonly next = input<string>();
  readonly resumed = output();
  /** The player wants a new campaign, and agreed that it may replace a save. */
  readonly startedNew = output();
  readonly practised = output();

  /** Whether the player is asked about replacing the save (AC-SAV-002.3). */
  protected readonly asking = signal(false);
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  private readonly document = inject(DOCUMENT);
  /** Not every browser can, such as those on some phones. */
  protected readonly canFill = this.document.fullscreenEnabled;
  /** Also changes without the button: with Escape, F11 or the phone's back gesture. */
  protected readonly full = signal(this.isFull());

  constructor() {
    // The button that asked is gone, and Cancel is the safe one.
    afterRenderEffect(() => this.cancelButton()?.nativeElement.focus());
  }

  /** A save that can't be read is one too (AC-SAV-001.6). */
  protected startNew({ status }: LoadedSave): void {
    if (status === 'none') this.startedNew.emit();
    else this.asking.set(true);
  }

  protected isFull(): boolean {
    return Boolean(this.document.fullscreenElement);
  }

  /** The whole page, so that it stays full screen in a mission. */
  protected toggleFull(): void {
    const done = this.isFull()
      ? this.document.exitFullscreen()
      : this.document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // The browser may refuse. The game works the same without it.
    done.catch(() => undefined);
  }
}
