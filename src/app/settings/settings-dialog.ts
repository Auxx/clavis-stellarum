import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { ChoiceDialog } from '../hub/choice-dialog';
import { Texts } from '../i18n/texts';
import { CampaignSettings } from './campaign-settings';
import { FullScreen } from './full-screen';
import { SoundSettings } from './sound-settings';
import { versionText } from './version';

/**
 * The settings, over whatever screen they were opened from (REQ-SET-001). Each change counts at
 * once. Its sections scroll, and the button to close it stays in sight.
 */
@Component({
  selector: 'app-settings-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CampaignSettings, ChoiceDialog, SoundSettings],
  template: `
    <app-choice-dialog
      class="dialog"
      [heading]="texts.text('settings.title')"
      [confirm]="texts.text('settings.close')"
      (confirmed)="left.emit()"
      (left)="left.emit()"
    >
      <section aria-labelledby="settings-sound">
        <h3 id="settings-sound">{{ texts.text('settings.sound.title') }}</h3>
        <app-sound-settings />
      </section>
      @if (fullScreen.available) {
        <section aria-labelledby="settings-screen">
          <h3 id="settings-screen">{{ texts.text('settings.screen.title') }}</h3>
          <label>
            <input
              type="checkbox"
              data-testid="full-screen"
              [checked]="fullScreen.on()"
              (change)="switchFull($event)"
            />
            {{ texts.text('settings.screen.full') }}
          </label>
        </section>
      }
      <app-campaign-settings (imported)="left.emit()" />
      <section aria-labelledby="settings-game">
        <h3 id="settings-game">{{ texts.text('settings.game.title') }}</h3>
        <!-- The dialog takes the menu of a long press and a right click away, which copy it. -->
        <p class="version" data-testid="version" (contextmenu)="$event.stopPropagation()">
          {{ version() }}
        </p>
      </section>
    </app-choice-dialog>
  `,
  styles: `
    .dialog {
      --width: 28rem;
    }

    /* The section "Campaign" is a component's, which spaces itself. */
    section + section,
    app-campaign-settings + section {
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

    /* The whole line can be pressed. */
    label {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 44px;
      cursor: pointer;
    }

    input {
      flex: none;
      width: 1.375rem;
      height: 1.375rem;
      margin: 0;
      accent-color: var(--ui-accent-light);
      /* Or it would be white while it is off. */
      color-scheme: dark;
      cursor: pointer;
    }

    input:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: 2px;
    }

    .version {
      width: fit-content;
      padding: 0.5rem 0;
      user-select: text;
      -webkit-touch-callout: default;
    }
  `,
})
export class SettingsDialog {
  protected readonly texts = inject(Texts);
  protected readonly fullScreen = inject(FullScreen);
  protected readonly version = versionText();
  /** The player closed it, with its button or Escape. */
  readonly left = output();

  protected switchFull({ target }: Event): void {
    const box = target as HTMLInputElement;
    const wanted = box.checked;
    // It goes on showing how things are, and follows once the browser has done it (AC-SET-003.2).
    box.checked = this.fullScreen.on();
    this.fullScreen.switch(wanted);
  }
}
