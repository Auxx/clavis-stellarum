import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  inject,
  input,
  output,
} from '@angular/core';
import { Texts } from '../i18n/texts';

/** Whether the device has a touchscreen, which has no right button and no keyboard. */
export const TOUCH_DEVICE = new InjectionToken<boolean>('TOUCH_DEVICE', {
  providedIn: 'root',
  factory: () => window.matchMedia('(any-pointer: coarse)').matches,
});

/**
 * The global actions besides pausing, which need no selection: go back to the camp, if there
 * is one, and, on touch, switch on box selection. It only shows what it is given and says what
 * was pressed.
 */
@Component({
  selector: 'app-action-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (hasCamp()) {
      <button type="button" class="button text" data-testid="action-home" (click)="home.emit()">
        {{ texts.text('hud.actionBar.showCamp') }}
      </button>
    }
    @if (touch) {
      <button
        type="button"
        class="button text"
        data-testid="action-box"
        [attr.aria-pressed]="boxNext()"
        (click)="box.emit()"
      >
        {{ texts.text('hud.actionBar.selectUnits') }}
      </button>
    }
  `,
  styles: `
    /* The mission screen places the buttons with the pause button. */
    :host {
      display: contents;
    }
  `,
})
export class ActionBar {
  protected readonly texts = inject(Texts);
  /** Whether box selection is on. */
  readonly boxNext = input.required<boolean>();
  /** Whether there is a camp to go back to (AC-MAP-002.5). */
  readonly hasCamp = input.required<boolean>();
  readonly box = output();
  readonly home = output();
  /** Fixed for the life of the screen: a touchscreen is rarely added or removed. */
  protected readonly touch = inject(TOUCH_DEVICE);
}
