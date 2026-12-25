import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
  inject,
} from '@angular/core';
import { TICK_RATE } from '../../game/clock';
import type { PersonId } from '../../game/story/people';
import { personName } from './names';
import { Portrait } from './portrait';
import { Texts } from '../i18n/texts';

/** A radio message that was sent, and when. */
export interface MessageView {
  who: PersonId;
  text: string;
  /** The tick of the mission in which it was sent. */
  tick: number;
}

/** The time in the mission, as minutes and seconds. */
export function missionTime(tick: number): string {
  const seconds = Math.floor(tick / TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Every radio message so far, the oldest first and scrolled to the newest, for the "Game paused"
 * dialog (AC-STO-002.6). It scrolls inside the dialog, and "Back" is always in view.
 */
@Component({
  selector: 'app-message-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portrait],
  template: `
    <!-- Takes the focus, so that the arrow keys scroll it in every browser. -->
    <ul #list tabindex="0" [attr.aria-label]="texts.text('hud.messages.label')">
      @for (message of messages(); track $index) {
        <li>
          <app-portrait aria-hidden="true" [who]="message.who" />
          <span class="words">
            <span class="time">{{ time(message.tick) }}</span>
            <strong>{{ name(message.who) }}</strong>
            {{ message.text }}
          </span>
        </li>
      }
    </ul>
    <button
      #backButton
      type="button"
      class="button primary"
      data-testid="messages-back"
      (click)="back.emit()"
    >
      {{ texts.text('hud.messages.back') }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-height: 0;
    }

    ul {
      display: grid;
      gap: 0.25rem;
      min-height: 0;
      margin: 0;
      padding: 0;
      font-size: 0.875rem;
      line-height: 1.25rem;
      overflow-y: auto;
      list-style: none;
      text-align: left;
      text-wrap: wrap;
      /* A finger scrolls it, although the page doesn't move (AC-APP-003.5). */
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    ul:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -2px;
    }

    li {
      display: flex;
      gap: 0.625rem;
      padding: 0.5rem 0.625rem 0.5rem 0.5rem;
      border-radius: 6px;
      background: rgb(var(--ui-light) / 8%);
    }

    app-portrait {
      flex: none;
      width: 44px;
    }

    .words {
      flex: 1;
      min-width: 0;
    }

    strong {
      display: block;
    }

    .time {
      float: right;
      margin-left: 0.5rem;
      color: rgb(var(--ui-light) / 65%);
      font-variant-numeric: tabular-nums;
    }

    button {
      flex: none;
    }
  `,
})
export class MessageHistory {
  protected readonly texts = inject(Texts);
  /** Every message so far, the oldest first. */
  readonly messages = input.required<readonly MessageView[]>();
  /** "Back" was pressed. */
  readonly back = output();

  protected readonly time = missionTime;
  protected readonly name = (who: PersonId) => personName(who, this.texts);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly backButton = viewChild.required<ElementRef<HTMLButtonElement>>('backButton');

  constructor() {
    afterNextRender(() => {
      const list = this.list().nativeElement;
      list.scrollTop = list.scrollHeight;
      this.backButton().nativeElement.focus({ preventScroll: true });
    });
  }
}
