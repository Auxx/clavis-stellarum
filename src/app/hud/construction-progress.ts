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
          class="button text"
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
    /* The mission screen places the button among the unit actions. */
    :host {
      display: contents;
    }

    /* In the middle at the bottom, between the global actions and the unit actions. */
    .progress {
      position: fixed;
      left: 50%;
      bottom: calc(var(--safe-bottom) + 0.5rem);
      translate: -50% 0;
      display: grid;
      padding: 0.25rem 0.75rem;
      border-radius: 4px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }

    progress {
      width: 9rem;
    }
  `,
})
export class ConstructionProgress {
  readonly site = input.required<Site | undefined>();
  /** The id of the building to cancel. */
  readonly cancelSite = output<number>();
  protected readonly names = NAMES;
}
