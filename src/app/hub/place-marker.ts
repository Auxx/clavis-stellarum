import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Texts } from '../i18n/texts';

/**
 * Marks a place in the city where the player can talk to somebody, or a building that they added: a
 * point on the building, and a label with the person and the place, joined by a line (AC-HUB-002.4,
 * D-5.15). Whoever shows it puts it
 * where the point is. Point, line and label are one button, whose box is the label.
 */
@Component({
  selector: 'app-place-marker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="button" [attr.data-testid]="testId()" (click)="chosen.emit()">
      <span class="line" aria-hidden="true"></span>
      <span class="point" [class.news]="news()" aria-hidden="true"></span>
      <span class="person" aria-hidden="true">{{ person() }}</span>
      <span class="place" aria-hidden="true">{{ place() }}</span>
      <!-- A screen reader reads this one sentence, in place of the parts of the label. -->
      <span class="spoken">{{ spoken() }}</span>
      @if (news()) {
        <span class="sign" data-testid="news" aria-hidden="true">!</span>
      }
    </button>
  `,
  styles: `
    :host {
      /* From the point to the middle of the label's lower edge. */
      --right: 20px;
      --up: 50px;
      --line: 54px;
      --lean: 22deg;
      /* The part of the label that is to the left of that. */
      --anchor: 50%;
      position: absolute;
      width: 0;
      height: 0;
    }

    /* On a low screen the city is small, and its places are close to each other. */
    @media (max-height: 38rem) {
      :host {
        --right: 11px;
        --up: 20px;
        --line: 23px;
        --lean: 29deg;
      }

      /* The label makes way for the one on its right. */
      :host(.aside) {
        --anchor: 100%;
      }

      /* And this one goes over the others, as far from its point as on a high screen. */
      :host(.above) {
        --right: 20px;
        --up: 50px;
        --line: 54px;
        --lean: 22deg;
        --anchor: 0%;
      }

      /* There is no room for two lines on every building. A screen reader still reads both. */
      :host(.building) .person {
        display: none;
      }
    }

    button {
      position: absolute;
      left: var(--right);
      top: calc(-1 * var(--up));
      translate: calc(-1 * var(--anchor)) -100%;
      padding: 0.3125rem 0.75rem 0.375rem;
      box-shadow: var(--ui-shadow);
      line-height: 1.15;
      text-align: left;
      white-space: nowrap;
      /* Room for the sign, when the city is scrolled to it. */
      scroll-margin-inline: 1rem;
    }

    .line,
    .point {
      position: absolute;
      left: calc(var(--anchor) - var(--right));
      top: calc(100% + var(--up));
    }

    .line {
      width: 2px;
      height: var(--line);
      margin: calc(-1 * var(--line)) 0 0 -1px;
      background: var(--ui-text);
      transform: rotate(var(--lean));
      transform-origin: bottom;
    }

    /* A dark ring round it, to show on any ground. Hollow once there is no news. */
    .point {
      box-sizing: border-box;
      width: 22px;
      height: 22px;
      margin: -11px 0 0 -11px;
      border: 3px solid var(--ui-text);
      border-radius: 50%;
      background: var(--ui-dark);
      box-shadow: 0 0 0 3px var(--ui-dark);
    }

    .point.news {
      background: var(--ui-text);
    }

    .person,
    .place {
      display: block;
    }

    .person {
      color: rgb(var(--ui-light) / 80%);
    }

    .place {
      font-size: 1.0625rem;
      font-weight: 700;
    }

    .sign {
      position: absolute;
      top: -10px;
      right: -10px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--ui-goal);
      color: var(--ui-dark);
      font-weight: 700;
      line-height: 22px;
      text-align: center;
    }

    /* For screen readers only. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class PlaceMarker {
  /** Who is there. For a building, that it is under construction or what it leads to. */
  readonly person = input.required<string>();
  readonly place = input.required<string>();
  /** Whether the person has something to say that the player hasn't heard (AC-HUB-002.2). */
  readonly news = input.required<boolean>();
  readonly testId = input.required<string>();
  readonly chosen = output();

  private readonly texts = inject(Texts);
  protected readonly spoken = computed(() =>
    this.texts.text(this.news() ? 'hub.markerNews' : 'hub.marker', {
      person: this.person(),
      place: this.place(),
    }),
  );
}
