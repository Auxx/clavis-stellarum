import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NAMES } from './alerts';
import type { Site } from './hud-state';

/**
 * How far a selected unfinished building has risen, and a button to cancel it
 * (AC-BLD-002.7). It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-construction-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    @if (site(); as now) {
      <div class="progress">
        <span>{{ names[now.type] }} {{ now.percent }}%</span>
        <progress
          max="100"
          [value]="now.percent"
          [attr.aria-label]="names[now.type] + ' construction'"
        ></progress>
      </div>
      @if (now.cancellable) {
        <button
          type="button"
          data-testid="site-cancel"
          aria-label="Cancel construction"
          (click)="cancelSite.emit(now.id)"
        >
          Cancel
        </button>
      }
    }
  `,
  styles: `
    /* Above the action bar, placed by hand in the same way. */
    :host {
      position: absolute;
      left: var(--safe-left);
      bottom: calc(var(--safe-bottom) + 3.75rem);
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    .progress {
      display: grid;
      padding: 0.25rem 0.75rem;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }

    progress {
      width: 9rem;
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
  `,
})
export class ConstructionProgress {
  readonly site = input.required<Site | undefined>();
  /** The id of the building to cancel. */
  readonly cancelSite = output<number>();
  protected readonly names = NAMES;
}
