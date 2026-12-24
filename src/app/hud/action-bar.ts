import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  inject,
  input,
  output,
} from '@angular/core';

/** Whether the device has a touchscreen, which has no right button and no keyboard. */
export const TOUCH_DEVICE = new InjectionToken<boolean>('TOUCH_DEVICE', {
  providedIn: 'root',
  factory: () => window.matchMedia('(any-pointer: coarse)').matches,
});

/**
 * The global actions besides pausing, which need no selection: go back to the camp and, on
 * touch, switch on box selection. It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-action-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <button
      type="button"
      class="button text"
      data-testid="action-home"
      aria-label="Go to camp"
      (click)="home.emit()"
    >
      Camp
    </button>
    @if (touch) {
      <button
        type="button"
        class="button text"
        data-testid="action-box"
        aria-label="Select with a box"
        [attr.aria-pressed]="boxNext()"
        (click)="box.emit()"
      >
        Box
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
  /** Whether box selection is on. */
  readonly boxNext = input.required<boolean>();
  readonly box = output();
  readonly home = output();
  /** Fixed for the life of the screen: a touchscreen is rarely added or removed. */
  protected readonly touch = inject(TOUCH_DEVICE);
}
