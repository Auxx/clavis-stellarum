import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  InjectionToken,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Texts } from '../i18n/texts';

/** Whether the device has a touchscreen, which has no right button and no keyboard. */
export const TOUCH_DEVICE = new InjectionToken<boolean>('TOUCH_DEVICE', {
  providedIn: 'root',
  factory: () => window.matchMedia('(any-pointer: coarse)').matches,
});

/**
 * The global actions besides pausing, which need no selection: go back to the camp, if there
 * is one, on touch switch on box selection, and with a radar open and close the minimap. It only
 * shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-action-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: {
    '(contextmenu)': '$event.preventDefault()',
    '[class.map-open]': "minimap() === 'open'",
  },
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
    <!-- The same button in both states, so that it keeps the focus. -->
    @if (minimap(); as now) {
      <button
        #mapButton
        type="button"
        class="button text map"
        data-testid="action-map"
        (click)="map.emit()"
      >
        {{ texts.text(now === 'open' ? 'hud.actionBar.closeMap' : 'hud.actionBar.map') }}
      </button>
    }
  `,
  styles: `
    /* The mission screen places the buttons with the pause button. */
    :host {
      display: contents;
    }

    /* On a phone the open minimap needs the room of the others (AC-RAD-003.2). */
    @media not ((min-width: 40.01rem) and (min-height: 37.5rem)) {
      :host(.map-open) .button:not(.map) {
        display: none;
      }
    }
  `,
})
export class ActionBar {
  protected readonly texts = inject(Texts);
  /** Whether box selection is on. */
  readonly boxNext = input.required<boolean>();
  /** Whether there is a camp to go back to (AC-MAP-002.5). */
  readonly hasCamp = input.required<boolean>();
  /** The state of the minimap. Undefined without a radar, which has no button (AC-RAD-003.1). */
  readonly minimap = input<'open' | 'closed'>();
  readonly box = output();
  readonly home = output();
  /** The minimap is to open or to close. */
  readonly map = output();
  private readonly mapButton = viewChild<ElementRef<HTMLButtonElement>>('mapButton');
  /** Fixed for the life of the screen: a touchscreen is rarely added or removed. */
  protected readonly touch = inject(TOUCH_DEVICE);

  /** For when the minimap that had the focus closes. */
  focusMap(): void {
    this.mapButton()?.nativeElement.focus();
  }
}
