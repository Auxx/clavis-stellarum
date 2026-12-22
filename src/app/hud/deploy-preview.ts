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
          data-testid="deploy-confirm"
          aria-label="Confirm deploying"
          [disabled]="!fits()"
          (click)="confirm.emit()"
        >
          Confirm
        </button>
        <button
          type="button"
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
    /* Above the action bar, which is placed by hand in the same way. */
    :host {
      position: absolute;
      left: var(--safe-left);
      bottom: calc(var(--safe-bottom) + 3.75rem);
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
