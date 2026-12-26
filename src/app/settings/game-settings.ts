import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { Texts } from '../i18n/texts';
import { Install } from '../offline/install';
import { versionText } from './version';

/** The section "Game" of the settings: installing the game (AC-OFF-003.2) and its version. */
@Component({
  selector: 'app-game-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="settings-game">
      <h3 id="settings-game">{{ texts.text('settings.game.title') }}</h3>
      @switch (install.way()) {
        @case ('button') {
          <button
            type="button"
            class="button"
            data-testid="install"
            #installButton
            (click)="ask(installButton)"
          >
            {{ texts.text('settings.game.install') }}
          </button>
        }
        @case ('homeScreen') {
          <p data-testid="install-how">{{ texts.text('settings.game.homeScreen') }}</p>
          <p>{{ texts.text('settings.game.ownCampaign') }}</p>
        }
        @case ('dock') {
          <p data-testid="install-how">{{ texts.text('settings.game.dock') }}</p>
          <p>{{ texts.text('settings.game.ownCampaign') }}</p>
        }
      }
      <!-- The dialog takes the menu of a long press and a right click away, which copy it. -->
      <p
        #versionLine
        class="version"
        tabindex="-1"
        data-testid="version"
        (contextmenu)="$event.stopPropagation()"
      >
        {{ version() }}
      </p>
    </section>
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

    p,
    .button {
      margin-top: 0.5rem;
    }

    .version {
      width: fit-content;
      margin-top: 0;
      padding: 0.5rem 0;
      user-select: text;
      -webkit-touch-callout: default;
    }

    /* It only gets the focus from the button above it. */
    .version:focus {
      outline: none;
    }
  `,
})
export class GameSettings {
  protected readonly texts = inject(Texts);
  protected readonly install = inject(Install);
  protected readonly version = versionText();
  private readonly injector = inject(Injector);
  private destroyed = false;
  private readonly versionLine = viewChild.required<ElementRef<HTMLElement>>('versionLine');

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
  }

  protected async ask(button: HTMLElement): Promise<void> {
    await this.install.ask();
    // The player closed the settings in the meantime, or can ask again.
    if (this.destroyed || this.install.way() === 'button') return;
    // The button goes, and the focus with it, unless the player has moved that on.
    if (document.activeElement !== button && document.activeElement !== document.body) return;
    afterNextRender(() => this.versionLine().nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
