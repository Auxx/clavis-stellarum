import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { LoadedSave } from '../campaign/save';
import { MissionGoal } from '../hud/mission-goal';
import { Texts } from '../i18n/texts';
import type { PlayTest } from './play-test-list';
import { PlayTestList } from './play-test-list';
import { TEST_MODE } from './test-mode';

/** Opening the game, with the choices of REQ-SAV-002. It says what was chosen. */
@Component({
  selector: 'app-start-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionGoal, PlayTestList],
  template: `
    @if (testMode) {
      <!-- Not in the first download, but fetched soon after it (AC-APP-001.2). -->
      @defer (when picking(); prefetch on idle) {
        @if (picking()) {
          <app-play-test-list (picked)="practised.emit($event)" (left)="picking.set(false)" />
        }
      } @error {
        @if (picking()) {
          <app-mission-goal
            [title]="texts.text('app.notLoaded.title')"
            [text]="texts.text('app.notLoaded.text')"
            [action]="texts.text('app.notLoaded.ok')"
            (start)="picking.set(false)"
          />
        }
      }
    }
    @if (!picking()) {
      <main class="page">
        <h1>{{ texts.text('start.title') }}</h1>
        <!-- All at once when the save is loaded, so that no button moves under a finger. -->
        @if (saved(); as save) {
          @if (save.status === 'unreadable') {
            <p data-testid="save-unreadable">
              {{ texts.text('start.unreadable') }}
            </p>
          }
          <!-- Cancel takes the place of the button that was pressed, so that a second press of a
             double one does no harm. -->
          @if (asking()) {
            <p id="new-question">
              {{ texts.text('start.replaceQuestion') }}
            </p>
            <button
              #cancelButton
              type="button"
              class="button"
              data-testid="new-cancel"
              aria-describedby="new-question"
              (click)="asking.set(false)"
            >
              {{ texts.text('start.cancel') }}
            </button>
            <button
              type="button"
              class="button primary"
              data-testid="new-confirm"
              aria-describedby="new-question"
              (click)="startedNew.emit()"
            >
              {{ texts.text('start.newCampaign') }}
            </button>
          } @else {
            @if (save.status === 'found') {
              <button
                type="button"
                class="button primary"
                data-testid="continue"
                (click)="resumed.emit()"
              >
                @if (choice()) {
                  {{ texts.text('start.continueChoice') }}
                } @else if (next(); as mission) {
                  {{ texts.text('start.continueWith', { mission }) }}
                } @else {
                  {{ texts.text('start.continue') }}
                }
              </button>
            }
            <button
              type="button"
              class="button"
              [class.primary]="save.status !== 'found'"
              data-testid="new-campaign"
              (click)="startNew(save)"
            >
              {{ texts.text('start.newCampaign') }}
            </button>
            @if (testMode) {
              <button
                type="button"
                class="button"
                data-testid="practice-battle"
                (click)="picking.set(true)"
              >
                {{ texts.text('start.practice') }}
              </button>
              <button
                type="button"
                class="button"
                data-testid="artwork"
                (click)="artworkOpened.emit()"
              >
                {{ texts.text('start.artwork') }}
              </button>
            }
            <button
              type="button"
              class="button"
              data-testid="settings"
              (click)="settingsOpened.emit()"
            >
              {{ texts.text('start.settings') }}
            </button>
            @if (updateReady()) {
              <!-- In a corner, so that no button moves when it comes. -->
              <button
                type="button"
                class="button update"
                data-testid="update"
                (click)="updated.emit()"
              >
                {{ texts.text('start.update') }}
              </button>
            }
          }
        }
      </main>
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .update {
      position: fixed;
      top: max(1rem, var(--safe-top));
      right: max(1rem, var(--safe-right));
    }
  `,
})
export class StartScreen {
  /** What is saved. Nothing until it is loaded, and then the choices show. */
  readonly saved = input.required<LoadedSave | undefined>();
  /** The name of the saved campaign's next mission. Nothing after the last one there is. */
  readonly next = input<string>();
  /** Whether there is more than one to choose from, so that none is named (REQ-HUB-009). */
  readonly choice = input(false);
  /** Whether a new version of the game waits to be started (AC-OFF-002.2). */
  readonly updateReady = input(false);
  readonly resumed = output();
  /** The player wants a new campaign, and agreed that it may replace a save. */
  readonly startedNew = output();
  /** A mission or development scenario was picked, to play outside the campaign. */
  readonly practised = output<PlayTest>();
  /** The page with all artwork is wanted, which only `?test` offers (AC-APP-009.1). */
  readonly artworkOpened = output();
  readonly settingsOpened = output();
  readonly updated = output();

  /** Whether the player is asked about replacing the save (AC-SAV-002.3). */
  protected readonly asking = signal(false);
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  protected readonly testMode = inject(TEST_MODE);
  /** Whether the list of play tests is in place of the choices (AC-APP-008.2). */
  protected readonly picking = signal(false);

  protected readonly texts = inject(Texts);

  constructor() {
    // The button that asked is gone, and Cancel is the safe one.
    afterRenderEffect(() => this.cancelButton()?.nativeElement.focus());
  }

  /** A save that can't be read is one too (AC-SAV-001.6). */
  protected startNew({ status }: LoadedSave): void {
    if (status === 'none') this.startedNew.emit();
    else this.asking.set(true);
  }
}
