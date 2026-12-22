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
 * Buttons for what a touch player can't do otherwise: clear the selection, stop,
 * switch on box selection and go back to the camp. It only shows what it is given
 * and says what was pressed.
 */
@Component({
  selector: 'app-action-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <button
      type="button"
      data-testid="action-clear"
      aria-label="Clear selection"
      [disabled]="!hasSelection()"
      (click)="clear.emit()"
    >
      Clear
    </button>
    <button
      type="button"
      data-testid="action-stop"
      aria-label="Stop"
      [disabled]="!hasSelection()"
      (click)="stop.emit()"
    >
      Stop
    </button>
    @if (touch) {
      <button
        type="button"
        data-testid="action-box"
        aria-label="Select with a box"
        [attr.aria-pressed]="boxNext()"
        (click)="box.emit()"
      >
        Box
      </button>
    }
    <button type="button" data-testid="action-home" aria-label="Go to camp" (click)="home.emit()">
      Camp
    </button>
  `,
  styles: `
    /* Placed by hand because an absolute box ignores the interface layer's padding.
       The layer lets events through, and so does the gap between buttons. */
    :host {
      position: absolute;
      left: var(--safe-left);
      bottom: var(--safe-bottom);
      display: flex;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.75rem;
      border: 1px solid rgb(255 255 255 / 60%);
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
      font-size: 0.875rem;
    }

    button:disabled {
      opacity: 0.4;
    }

    button[aria-pressed='true'] {
      background: #245c9c;
      border-color: #fff;
    }
  `,
})
export class ActionBar {
  readonly hasSelection = input.required<boolean>();
  /** Whether box selection is on. */
  readonly boxNext = input.required<boolean>();
  readonly clear = output();
  readonly stop = output();
  readonly box = output();
  readonly home = output();
  /** Fixed for the life of the screen: a touchscreen is rarely added or removed. */
  protected readonly touch = inject(TOUCH_DEVICE);
}
