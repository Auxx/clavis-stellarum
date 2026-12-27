import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import type { Point } from '../render/camera';
import { GoalSign } from './goal-sign';
import type { GoalView } from './hud-state';
import { Texts } from '../i18n/texts';

/**
 * What the player has to do next (AC-STO-003.1): text on the map at the top left, or rows under
 * the resource bar on a phone held upright (AC-STO-003.7). Only the goals take a press, not the
 * map beside them. It only shows what it is given and says what was pressed.
 *
 * The classes `beside-panel` and `paused` on it say that a menu takes the left side, and that the
 * dialog of a paused game lists the goals.
 */
@Component({
  selector: 'app-goal-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GoalSign, NgTemplateOutlet],
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <!-- Always there, because a screen reader only announces what is added to it. Apart from the
         list, whose counts and countdowns change. -->
    <div
      class="announcement"
      role="log"
      aria-live="polite"
      [attr.aria-label]="texts.text('hud.goalList.news')"
    >
      @for (goal of goals(); track goal.id) {
        <p>{{ texts.text('hud.goalList.newGoal', { goal: goal.text }) }}</p>
        @if (goal.done) {
          <p>{{ texts.text('hud.goalList.goalDone', { goal: goal.text }) }}</p>
        }
      }
    </div>
    @if (shown().length > 0) {
      <ul [attr.aria-label]="texts.text('hud.goalList.label')">
        @for (goal of shown(); track goal.id) {
          <li animate.enter="come">
            @if (goal.place; as place) {
              <button
                type="button"
                class="goal"
                data-testid="goal"
                [class.done]="goal.done"
                (click)="show.emit(place)"
              >
                <ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ goal }" />
              </button>
            } @else {
              <div class="goal" data-testid="goal" [class.done]="goal.done">
                <ng-container [ngTemplateOutlet]="content" [ngTemplateOutletContext]="{ goal }" />
              </div>
            }
            @if (goal.canEnd) {
              <button
                type="button"
                class="button end"
                data-testid="goal-end"
                (click)="countdownEnded.emit(goal.id)"
              >
                {{ texts.text('hud.goalList.endCountdown') }}
              </button>
            }
          </li>
        }
      </ul>
    }
    <ng-template #content let-goal="goal">
      <app-goal-sign [done]="goal.done" />
      <span class="words">
        <span class="text">{{ goal.text }}</span>
        &ngsp;
        @if (!goal.done && goal.amount) {
          <span class="amount">{{ goal.amount }}</span>
        }
      </span>
    </ng-template>
  `,
  styles: `
    /* Placed by hand, because an absolute box ignores the interface layer's padding. Beside the
       notifications, which are 17rem wide. */
    :host {
      position: absolute;
      z-index: var(--layer-shadow);
      top: calc(var(--bar-height) + 0.25rem);
      left: var(--safe-left);
      right: 17rem;
      padding: 0 0.5rem;
      pointer-events: none;
      transition: left 0.2s;
    }

    /* Then the notifications are only an icon. */
    :host(.beside-panel) {
      left: calc(var(--safe-left) + 18rem);
      right: calc(var(--safe-right) + 48px);
    }

    ul {
      display: grid;
      justify-items: start;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* 36 pixels high and not 44, to keep the map free (D-35.10). */
    .goal {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 36px;
      /* The letters of two lines are a little higher than the lines. */
      padding: 0.1875rem 0.25rem;
      border: 0;
      background: none;
      color: var(--ui-text);
      font: inherit;
      font-weight: 700;
      line-height: 1.2;
      text-align: left;
      text-shadow: var(--ui-outline);
      user-select: none;
      -webkit-touch-callout: none;
      pointer-events: auto;
    }

    li:has(.end) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 0.5rem;
    }

    .end {
      min-height: 44px;
      pointer-events: auto;
    }

    button.goal {
      cursor: pointer;
    }

    button.goal:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -2px;
    }

    .goal.done {
      color: var(--ui-done);
    }

    /* The amount follows the last word, also of a goal that takes two lines. */
    .words {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .amount {
      margin-left: 0.25rem;
      white-space: nowrap;
      color: var(--ui-goal);
      font-variant-numeric: tabular-nums;
    }

    @media (hover: hover) {
      button.goal:hover .text {
        text-decoration: underline;
      }
    }

    /* The dialog of a paused game lists them, unless it makes way for a menu. */
    @media (min-width: 40.01rem) {
      :host(.paused) ul {
        visibility: hidden;
      }
    }

    @media (max-width: 40rem) and (orientation: landscape) {
      :host(.paused:not(.beside-panel)) ul {
        visibility: hidden;
      }
    }

    /* A part of the bar on a phone held upright. The mission screen measures its height, and what
       hangs from the bar starts below it. */
    @media (max-width: 40rem) and (orientation: portrait) {
      :host,
      :host(.beside-panel) {
        z-index: var(--layer-bar);
        top: var(--bar-height);
        left: 0;
        right: 0;
        padding: 0 var(--safe-right) 0 var(--safe-left);
        background: var(--ui-bar);
        pointer-events: auto;
        transition: none;
      }

      ul {
        justify-items: stretch;
        padding: 0 0.25rem 0.25rem;
      }

      li {
        border-top: 1px solid rgb(var(--ui-light) / 12%);
      }

      li:has(.end) {
        flex-wrap: nowrap;
      }

      .end {
        flex: none;
      }

      .goal {
        width: 100%;
        min-height: 32px;
        font-size: 0.875rem;
        font-weight: 500;
        text-shadow: none;
      }

      .words {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .amount {
        margin-left: auto;
        padding-right: 0.25rem;
      }
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: translateX(-24px);
      }
    }

    @keyframes pop {
      50% {
        transform: scale(1.6);
      }
    }

    .come {
      animation: come 450ms ease-out;
    }

    .come app-goal-sign {
      animation: pop 450ms ease-out;
    }

    @media (prefers-reduced-motion: reduce) {
      :host {
        transition: none;
      }

      .come,
      .come app-goal-sign {
        animation-duration: 1ms;
      }
    }

    /* For screen readers only. */
    .announcement {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class GoalList {
  protected readonly texts = inject(Texts);
  /** Every goal so far, the oldest first, to say what is new and what is done. */
  readonly goals = input.required<readonly GoalView[]>();
  /** Those to show. */
  readonly shown = input.required<readonly GoalView[]>();
  /** The place to move the camera to, in tiles. */
  readonly show = output<Point>();
  /** The player ends the countdown of the goal with this id. */
  readonly countdownEnded = output<string>();
}
