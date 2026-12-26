import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { Point } from '../render/camera';
import { Portrait } from './portrait';
import { type Notification, spokenOf } from './notifications';
import { Texts } from '../i18n/texts';

/**
 * Shows the notifications in a list that hangs from the top bar on the right, the most urgent
 * first. While a menu is open on the left it is only an icon, in the colour of the most urgent
 * one (D-35.8). It only shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-notification-area',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portrait],
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <!-- Always there, because a screen reader only announces what is added to it. Apart from the
         list, whose order and countdowns change. -->
    <div
      class="announcement"
      role="log"
      aria-live="polite"
      [attr.aria-label]="texts.text('hud.notifications.label')"
    >
      @for (notice of oldestFirst(); track notice.id) {
        <p>{{ spoken(notice) }}</p>
      }
    </div>
    @if (mostUrgent(); as urgency) {
      @if (collapsed()) {
        <button
          type="button"
          class="icon"
          data-testid="notifications-expand"
          animate.enter="slide-in"
          animate.leave="slide-out"
          [class]="urgency"
          [attr.aria-label]="texts.count('hud.notifications.expand', notices().length)"
          (click)="expand.emit()"
        >
          <!-- circle-exclamation-point from Lucide (lucide.dev), ISC licence. -->
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" x2="12" y1="8" y2="12" />
            <line x1="12" x2="12.01" y1="16" y2="16" />
          </svg>
        </button>
      } @else {
        <ul
          data-testid="notifications"
          [attr.aria-label]="texts.text('hud.notifications.label')"
          animate.enter="slide-in"
          animate.leave="slide-out"
        >
          @for (notice of notices(); track notice.id) {
            <li [class]="notice.urgency" [attr.data-testid]="'notice-' + notice.urgency">
              @if (notice.more || notice.place) {
                <button type="button" data-testid="notice-open" (click)="press(notice)">
                  @if (notice.who; as who) {
                    <app-portrait aria-hidden="true" [who]="who" />
                  }
                  <span class="words">
                    @if (notice.title) {
                      <strong>{{ notice.title }}</strong>
                    }
                    {{ notice.text }}
                  </span>
                  <span class="action">{{
                    texts.text(notice.more ? 'hud.notifications.read' : 'hud.notifications.show')
                  }}</span>
                </button>
              } @else {
                <p>
                  @if (notice.who; as who) {
                    <app-portrait aria-hidden="true" [who]="who" />
                  }
                  <span class="words">
                    @if (notice.title) {
                      <strong>{{ notice.title }}</strong>
                    }
                    {{ notice.text }}
                  </span>
                </p>
              }
              @if (notice.progress !== undefined) {
                <progress
                  max="100"
                  [value]="notice.progress"
                  [attr.aria-label]="spoken(notice)"
                ></progress>
              }
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    /* The mission screen places it below the top bar. */
    :host {
      position: relative;
      z-index: var(--layer-submenu);
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      width: 100%;
      pointer-events: none;
    }

    ul,
    .icon {
      box-sizing: border-box;
      border-radius: 0 0 0 8px;
      background: var(--ui-bar);
      box-shadow: var(--ui-shadow);
      pointer-events: auto;
    }

    ul {
      display: grid;
      gap: 0.25rem;
      width: min(17rem, 100%);
      /* Leaves most of the battle in view, and scrolls. */
      max-height: min(40dvh, 15rem, calc(100dvh - var(--hud-top) - var(--hud-bottom)));
      overflow-y: auto;
      margin: 0;
      padding: 0.5rem calc(var(--safe-right) + 0.5rem) 0.5rem 0.5rem;
      color: var(--ui-text);
      font-size: 0.875rem;
      line-height: 1.25rem;
      list-style: none;
      font-variant-numeric: tabular-nums;
      /* A finger scrolls it, although the page doesn't move (AC-APP-003.5). */
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    li {
      border-radius: 6px;
      background: rgb(var(--ui-light) / 8%);
    }

    li.alert {
      background: #5a1f1c;
    }

    li.warning {
      background: #4d3d12;
    }

    p,
    li > button {
      margin: 0;
      padding: 0.5rem 0.75rem;
    }

    strong {
      display: block;
    }

    /* A message from a person has their portrait on the left, and the name above the text
       (D-35.10). */
    p {
      display: flex;
      gap: 0.75rem;
    }

    app-portrait {
      flex: none;
      width: 44px;
    }

    .words {
      flex: 1;
      min-width: 0;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    li > button {
      display: flex;
      /* What it does is beside the first line, however long the text is. */
      align-items: flex-start;
      gap: 0.75rem;
      width: 100%;
      min-height: 44px;
      padding-block: 0.75rem;
      border: 0;
      border-radius: inherit;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    /* Inside the list, which would cut off an outline around the button. */
    li > button:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -3px;
    }

    .action {
      flex: none;
      margin-left: auto;
      text-decoration: underline;
    }

    p:has(app-portrait),
    li > button:has(app-portrait) {
      gap: 0.625rem;
      padding: 0.5rem 0.625rem 0.5rem 0.5rem;
    }

    progress {
      display: block;
      width: calc(100% - 1.5rem);
      margin: 0 0.75rem 0.625rem;
    }

    .icon {
      display: grid;
      place-items: center;
      min-width: 48px;
      min-height: 48px;
      padding: 0 var(--safe-right) 0 0;
      border: 0;
      color: var(--ui-text);
      cursor: pointer;
    }

    .icon.alert {
      color: #ff7a60;
    }

    .icon.warning {
      color: #ffd24d;
    }

    /* While one slides out, the other takes its place. */
    .slide-out {
      position: absolute;
      top: 0;
      right: 0;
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
export class NotificationArea {
  protected readonly texts = inject(Texts);
  /** What to show, in order. */
  readonly notices = input.required<readonly Notification[]>();
  /** Whether a menu takes the room. */
  readonly collapsed = input(false);
  /** The place to move the camera to, in tiles. */
  readonly show = output<Point>();
  /** The one whose text the player wants to read in a dialog. */
  readonly read = output<Notification>();
  /** The icon was pressed. */
  readonly expand = output();

  protected readonly spoken = (notice: Notification) => spokenOf(notice, this.texts);
  protected readonly mostUrgent = computed(() => this.notices()[0]?.urgency);
  /** In the order they came, so that a new one is added at the end. */
  protected readonly oldestFirst = computed(() => [...this.notices()].sort((a, b) => a.id - b.id));

  protected press(notice: Notification): void {
    if (notice.more) this.read.emit(notice);
    else if (notice.place) this.show.emit(notice.place);
  }
}
