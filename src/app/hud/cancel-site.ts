import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { Site } from './hud-state';
import { Texts } from '../i18n/texts';

/**
 * A button to cancel a selected unfinished building (AC-BLD-002.7). How far it has risen is a
 * notification. It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-cancel-site',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (site(); as now) {
      @if (now.cancellable) {
        <button
          type="button"
          class="button text"
          data-testid="site-cancel"
          [attr.aria-label]="texts.text('hud.cancelSite.label')"
          (click)="cancelSite.emit(now.id)"
        >
          {{ texts.text('hud.cancelSite.cancel') }}
        </button>
      }
    }
  `,
  styles: `
    /* The mission screen places the button among the unit actions. */
    :host {
      display: contents;
    }
  `,
})
export class CancelSite {
  protected readonly texts = inject(Texts);
  readonly site = input.required<Site | undefined>();
  /** The id of the building to cancel. */
  readonly cancelSite = output<number>();
}
