import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** A card in a choice dialog. The picked one has a tick and a frame, so not only another colour. */
@Component({
  selector: 'app-choice-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      [attr.data-testid]="testId()"
      [attr.aria-pressed]="picked()"
      (click)="chosen.emit()"
    >
      <ng-content />
      @if (picked()) {
        <svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
      }
    </button>
  `,
  styles: `
    :host {
      display: grid;
      min-width: 0;
    }

    button {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      padding: var(--card-padding, 0.875rem);
      border: 2px solid transparent;
      border-radius: 8px;
      background: #232831;
      color: inherit;
      font: inherit;
      font-size: 0.9375rem;
      line-height: 1.35;
      text-align: left;
      overflow: hidden;
      cursor: pointer;
    }

    @media (hover: hover) {
      button:hover {
        background: var(--ui-button);
      }
    }

    button[aria-pressed='true'] {
      border-color: #6db3f2;
      background: #1e3a59;
    }

    button:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: 1px;
    }

    .tick {
      position: absolute;
      top: 10px;
      right: 10px;
      box-sizing: border-box;
      width: 26px;
      height: 26px;
      padding: 4px;
      border-radius: 50%;
      background: #6db3f2;
      color: var(--ui-dark);
      fill: none;
      stroke: currentColor;
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class ChoiceCard {
  readonly picked = input.required<boolean>();
  readonly testId = input.required<string>();
  readonly chosen = output();
}
