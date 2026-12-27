import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Campaign } from '../campaign/campaign';
import type { CampaignSave, LoadedSave } from '../campaign/save';
import { readSaveFile, saveFileName, saveFileText } from '../campaign/save-file';
import { SaveStore } from '../campaign/save-store';
import { Texts } from '../i18n/texts';

/** Long enough for the browser to have started the download. */
const REVOKE_AFTER_MS = 60_000;

/** What the player is asked before an import replaces a save (AC-SAV-003.5). */
interface Question {
  current: LoadedSave;
  wanted: CampaignSave;
}

/** The section "Campaign" of the settings, with the save in a file (REQ-SAV-003). */
@Component({
  selector: 'app-campaign-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Nothing until the save is loaded, so that no button moves under a finger. -->
    @if (saved(); as save) {
      @if (save.status === 'found' || canImport()) {
        <section aria-labelledby="settings-campaign">
          <h3 id="settings-campaign">{{ texts.text('settings.campaign.title') }}</h3>
          @if (question(); as asked) {
            <p id="import-question">{{ mine(asked) }} {{ theirs(asked) }}</p>
            <div class="buttons answers">
              <button
                #cancelButton
                type="button"
                class="button"
                data-testid="import-cancel"
                aria-describedby="import-question"
                (click)="cancel()"
              >
                {{ texts.text('settings.campaign.cancel') }}
              </button>
              <button
                type="button"
                class="button primary"
                data-testid="import-confirm"
                aria-describedby="import-question"
                (click)="replace(asked.wanted)"
              >
                {{ texts.text('settings.campaign.import') }}
              </button>
            </div>
          } @else {
            <div class="buttons">
              @if (save.status === 'found') {
                <button
                  type="button"
                  class="button"
                  data-testid="save-export"
                  (click)="download(save.save)"
                >
                  {{ texts.text('settings.campaign.export') }}
                </button>
              }
              @if (canImport()) {
                <button
                  #importButton
                  type="button"
                  class="button"
                  data-testid="save-import"
                  (click)="openFile()"
                >
                  {{ texts.text('settings.campaign.import') }}
                </button>
              }
            </div>
          }
          <!-- There before the text comes, so that a screen reader says it. -->
          <div role="alert">
            @if (refused(); as why) {
              <p data-testid="import-refused">{{ reason(why) }}</p>
            }
          </div>
          @if (canImport()) {
            <input
              #fileInput
              type="file"
              accept=".json,application/json"
              hidden
              data-testid="import-file"
              (change)="choose(fileInput)"
            />
          }
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    /* As the other sections of the settings. */
    section {
      margin-top: 1rem;
    }

    h3,
    p {
      margin: 0;
    }

    h3 {
      color: rgb(var(--ui-light) / 80%);
      font-size: 0.875rem;
    }

    p {
      margin-top: 0.5rem;
    }

    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }

    /* The answers to a question stand at the right, as in the other wide dialogs (D-52.1). */
    .answers {
      justify-content: end;
    }
  `,
})
export class CampaignSettings {
  protected readonly texts = inject(Texts);
  private readonly campaign = inject(Campaign);
  private readonly store = inject(SaveStore);
  private readonly injector = inject(Injector);
  /** A save was imported, and the start screen offers it now. */
  readonly imported = output();

  /** What is saved. Undefined until it is loaded. */
  protected readonly saved = signal<LoadedSave | undefined>(undefined);
  protected readonly question = signal<Question | undefined>(undefined);
  /** Why the file that was chosen can't be used (AC-SAV-003.4). */
  protected readonly refused = signal<'newer' | 'notASave' | undefined>(undefined);
  /** A mission would go on in a campaign that is gone (AC-SAV-003.6). */
  protected readonly canImport = computed(() => this.campaign.place().at !== 'mission');

  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly importButton = viewChild<ElementRef<HTMLButtonElement>>('importButton');
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  private importing = false;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    void this.store.load().then((loaded) => this.saved.set(loaded));
    // The button that was pressed is gone, and Cancel is the safe one.
    afterRenderEffect(() => this.cancelButton()?.nativeElement.focus());
  }

  protected mine({ current }: Question): string {
    return current.status === 'found'
      ? this.texts.count('settings.campaign.saved', current.save.statements.length)
      : this.texts.text('settings.campaign.unreadable');
  }

  protected theirs({ wanted }: Question): string {
    return this.texts.count('settings.campaign.file', wanted.statements.length);
  }

  protected reason(why: 'newer' | 'notASave'): string {
    return this.texts.text(`settings.campaign.${why}`);
  }

  protected openFile(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected download(save: CampaignSave): void {
    const url = URL.createObjectURL(new Blob([saveFileText(save)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = saveFileName(new Date());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  }

  /** The player has chosen a file, or none. */
  protected async choose(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Or choosing the same file again would change nothing.
    input.value = '';
    if (!file) return;
    this.refused.set(undefined);
    const read = await readSaveFile(file);
    if (read.status !== 'found') {
      this.refused.set(read.status);
      return;
    }
    // Loaded anew, because another tab may have saved.
    const current = await this.store.load();
    // The player closed the settings in the meantime.
    if (this.destroyed) return;
    this.saved.set(current);
    if (current.status === 'none') await this.replace(read.save);
    else this.question.set({ current, wanted: read.save });
  }

  protected cancel(): void {
    this.question.set(undefined);
    afterNextRender(() => this.importButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected async replace(save: CampaignSave): Promise<void> {
    // The second press of a double one.
    if (this.importing) return;
    this.importing = true;
    await this.campaign.importSave(save);
    this.importing = false;
    if (!this.destroyed) this.imported.emit();
  }
}
