import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { DeployStage } from '../input/deploy-preview';

/**
 * The buttons for deploying: one to start while a mobile camp is selected, then confirm and
 * cancel while the player looks at the place. It only shows what it is given and says what
 * was pressed.
 */
@Component({
  selector: 'app-deploy-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @switch (stage()) {
      @case ('available') {
        <button
          type="button"
          class="button text"
          data-testid="deploy-start"
          aria-label="Deploy camp"
          (click)="start.emit()"
        >
          Deploy
        </button>
      }
      @case ('previewing') {
        <button
          type="button"
          class="button text"
          data-testid="deploy-confirm"
          aria-label="Confirm deploying"
          [disabled]="!fits()"
          (click)="confirm.emit()"
        >
          Confirm
        </button>
        <button
          type="button"
          class="button text"
          data-testid="deploy-cancel"
          aria-label="Cancel deploying"
          (click)="dismiss.emit()"
        >
          Cancel
        </button>
      }
    }
  `,
  styles: `
    /* The mission screen places the buttons among the unit actions. */
    :host {
      display: contents;
    }
  `,
})
export class DeployBar {
  readonly stage = input.required<DeployStage>();
  /** Whether the camp centre fits where the mobile camp stands. */
  readonly fits = input.required<boolean>();
  readonly start = output();
  readonly confirm = output();
  readonly dismiss = output();
}
