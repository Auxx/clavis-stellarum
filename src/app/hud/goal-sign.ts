import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Texts } from '../i18n/texts';

/** What stands before a goal: a yellow diamond, or a green tick once it is done (D-35.10). */
@Component({
  selector: 'app-goal-sign',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (done()) {
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" data-sign="done">
        <path d="M2 9.5l5 5L16 4" class="under" />
        <path d="M2 9.5l5 5L16 4" class="tick" />
      </svg>
      <span class="spoken">{{ texts.text('hud.goalSign.done') }}&ngsp;</span>
    } @else {
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" data-sign="open">
        <path d="M9 1l8 8-8 8-8-8z" class="diamond" />
      </svg>
    }
  `,
  styles: `
    :host {
      position: relative;
      flex: none;
      width: 18px;
      height: 18px;
    }

    svg {
      display: block;
      overflow: visible;
    }

    .under,
    .tick {
      fill: none;
      stroke: var(--ui-dark);
      stroke-width: 5.5;
    }

    .tick {
      stroke: var(--ui-done);
      stroke-width: 3;
    }

    .diamond {
      fill: var(--ui-goal);
      stroke: var(--ui-dark);
      stroke-width: 1.5;
    }

    /* For screen readers only. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class GoalSign {
  protected readonly texts = inject(Texts);
  readonly done = input.required<boolean>();
}
