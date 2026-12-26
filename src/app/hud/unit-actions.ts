import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { SETTLE_MS } from './settle';
import { Texts } from '../i18n/texts';

/**
 * What can be done with any selection: stop the selected units and clear the selection. Nothing
 * shows without one. It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-unit-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (hasUnits()) {
      <!-- An order, which has a sound of its own. -->
      <button
        type="button"
        class="button text"
        data-testid="action-stop"
        data-sound="none"
        (click)="stop.emit()"
      >
        {{ texts.text('hud.unitActions.stop') }}
      </button>
    }
    @if (hasSelection()) {
      <button
        type="button"
        class="button text"
        data-testid="action-clear"
        [attr.aria-label]="texts.text('hud.unitActions.clearSelection')"
        (click)="pressClear($event)"
      >
        {{ texts.text('hud.unitActions.clear') }}
      </button>
    }
  `,
  styles: `
    /* The mission screen places the buttons, after those of what is selected. */
    :host {
      display: contents;
    }
  `,
})
export class UnitActions {
  protected readonly texts = inject(Texts);
  /** Whether a unit or a building is selected. */
  readonly hasSelection = input.required<boolean>();
  /** Whether a unit is selected. A building has nothing to stop. */
  readonly hasUnits = input.required<boolean>();
  readonly clear = output();
  readonly stop = output();
  /** These buttons come back when placing or deploying ends. */
  private readonly shownMs = performance.now();

  /** The second press of a double one on Cancel, which was in the same place, does nothing. */
  protected pressClear(event: Event): void {
    const { pointerType } = event as PointerEvent;
    if (pointerType && performance.now() - this.shownMs < SETTLE_MS) {
      // So that it isn't heard either.
      event.preventDefault();
      return;
    }
    this.clear.emit();
  }
}
