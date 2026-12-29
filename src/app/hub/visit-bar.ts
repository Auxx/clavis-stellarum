import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import type { Boost, HubBuilding, MiniGame, Offers, Visit } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { boostOf } from './mini-games/boost';

/** What the buttons open. */
export type VisitChoice = 'research' | 'build' | 'game';

const TICK = 'm5 12 5 5 9-10';
const ICONS: Readonly<Record<VisitChoice, string>> = {
  research: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.500 15h9',
  build: 'M4 21V9l8-5 8 5v12M4 21h16M9 21v-7h6v7',
  game: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h7v7M7 10v7h7',
};

/**
 * A button for each thing that the player can do in this visit to the hub (AC-HUB-005.2), with a
 * sign while it is still to do, and then a tick with what was chosen. What isn't open isn't there.
 */
@Component({
  selector: 'app-visit-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': "texts.text('hub.visit.title')" },
  template: `
    @for (button of buttons(); track button.id) {
      <button
        type="button"
        class="button"
        [class.done]="button.chosen"
        [attr.data-testid]="'visit-' + button.id"
        (click)="opened.emit(button.id)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="button.icon" /></svg>
        <span class="label" aria-hidden="true">
          <b>{{ button.name }}</b>
          <span class="state">{{ button.state }}</span>
        </span>
        <!-- A screen reader reads this one sentence, in place of the parts of the label. -->
        <span class="spoken">{{ button.spoken }}</span>
        @if (!button.chosen) {
          <span class="sign" data-testid="to-do" aria-hidden="true">!</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.5rem;
    }

    .button {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.625rem;
      min-height: 52px;
      padding: 0.25rem 0.875rem 0.25rem 0.625rem;
      box-shadow: var(--ui-shadow);
      line-height: 1.2;
      text-align: left;
      pointer-events: auto;
    }

    svg {
      flex: none;
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      color: var(--ui-goal);
    }

    .done svg {
      color: var(--ui-done);
    }

    b,
    .state {
      display: block;
    }

    b {
      font-size: 0.9375rem;
    }

    .state {
      color: rgb(var(--ui-light) / 80%);
      font-size: 0.8125rem;
    }

    /* The same as on the markers. */
    .sign {
      position: absolute;
      top: -10px;
      right: -6px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--ui-goal);
      color: var(--ui-dark);
      font-weight: 700;
      line-height: 22px;
      text-align: center;
    }

    @media (max-width: 35rem) {
      .button {
        flex: 1 1 0;
        gap: 0.3125rem;
        min-width: 0;
        /* Low, because the market stands right above it. */
        min-height: 44px;
        padding: 0.125rem 0.375rem;
      }

      /* Three of them have to fit on 360 pixels. */
      svg {
        width: 18px;
        height: 18px;
      }

      b {
        font-size: 0.875rem;
        white-space: nowrap;
      }

      .state {
        font-size: 0.75rem;
      }

      /* One line each, to stay low. The dialog has a long name in full. */
      .label {
        min-width: 0;
      }

      .state {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    @media (max-height: 30rem) {
      .button {
        min-height: 44px;
      }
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
export class VisitBar {
  protected readonly texts = inject(Texts);
  readonly offers = input.required<Offers>();
  readonly visit = input.required<Visit>();
  /** What winning each mini game gives. */
  readonly boosts = input.required<Readonly<Record<MiniGame, Boost>>>();
  readonly opened = output<VisitChoice>();

  protected readonly buttons = computed(() => {
    const { research, miniGame } = this.visit();
    const offers = this.offers();
    const button = (id: VisitChoice, chosen: string | null) => {
      const name = this.texts.text(`hub.visit.${id}`);
      return {
        id,
        name,
        chosen: chosen !== null,
        icon: chosen === null ? ICONS[id] : TICK,
        state: chosen ?? this.texts.text('hub.visit.chooseOne'),
        spoken:
          chosen === null
            ? this.texts.text('hub.visit.open', { name })
            : this.texts.text('hub.visit.chosen', { name, choice: chosen }),
      };
    };
    return [
      ...(offers.research.length > 0
        ? [button('research', research && this.texts.text(`hub.research.${research}.name`))]
        : []),
      ...(offers.buildings.length + offers.upgrades.length + offers.rebuilds.length > 0
        ? [button('build', this.construction())]
        : []),
      ...(miniGame || offers.miniGames.length > 0 ? [this.gameButton(miniGame)] : []),
    ];
  });

  /** What is built, upgraded or rebuilt, or null. */
  private construction(): string | null {
    const { building, upgrade, rebuild } = this.visit();
    const nameOf = (id: HubBuilding) => this.texts.text(`hub.build.${id}.name`);
    if (building) return nameOf(building);
    if (upgrade) return this.texts.text('hub.build.upgradeOf', { building: nameOf(upgrade) });
    if (rebuild) return this.texts.text('hub.build.rebuildOf', { building: nameOf(rebuild) });
    return null;
  }

  /** It has one attempt in place of a choice (AC-HUB-008.2). */
  private gameButton(played: Visit['miniGame']) {
    const state = played ? (played.won ? 'boostWon' : 'noBoost') : 'oneAttempt';
    let spoken = this.texts.text(played ? 'hub.visit.gameLost' : 'hub.visit.gameOpen');
    if (played?.won) {
      const boost = boostOf(played.game, this.boosts()[played.game], this.texts);
      spoken = this.texts.text('hub.visit.gameWon', { boost });
    }
    return {
      id: 'game' as const,
      name: this.texts.text('hub.visit.game'),
      chosen: played !== null,
      icon: played ? TICK : ICONS.game,
      state: this.texts.text(`hub.visit.${state}`),
      spoken,
    };
  }
}
