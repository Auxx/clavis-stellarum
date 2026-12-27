import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  type PlayTestState,
  playTestOptionsOf,
  withoutPlayTestBuildings,
  withPlayTestBoost,
  withPlayTestBuilding,
  withPlayTestResearch,
  withPlayTestUpgrade,
} from '../../game/campaign/play-test-state';
import { boostsOf } from '../../game/campaign/visit';
import type { Scenario } from '../../game/scenarios/scenario';
import { ChoiceCard } from '../hub/choice-card';
import { ChoiceDialog } from '../hub/choice-dialog';
import { boostAmountOf } from '../hub/mini-games/boost';
import { gainOf } from '../hub/research-dialog';
import { Texts } from '../i18n/texts';

/** One thing to choose, or none of its section, which has no text. */
interface Card {
  testId: string;
  name: string;
  what?: string;
  /** The value that it changes, before and after. */
  gain?: string;
  picked: boolean;
  /** What is chosen once this card is pressed. */
  next: PlayTestState;
}

/**
 * Chooses what the player has in a mission that is started on its own (REQ-APP-010). It offers only
 * what a campaign can have by then.
 */
@Component({
  selector: 'app-play-test-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChoiceCard, ChoiceDialog],
  template: `
    <app-choice-dialog
      [heading]="heading()"
      [lead]="texts.text('playTest.lead')"
      [cancel]="texts.text('playTest.cancel')"
      [confirm]="texts.text('playTest.start')"
      (confirmed)="confirmed.emit(state())"
      (left)="left.emit()"
    >
      @for (section of sections(); track section.id) {
        <div role="group" [attr.aria-labelledby]="'play-test-' + section.id">
          <h3 [id]="'play-test-' + section.id">{{ section.name }}</h3>
          <div class="cards">
            @for (card of section.cards; track card.testId) {
              <app-choice-card
                [testId]="card.testId"
                [picked]="card.picked"
                (chosen)="state.set(card.next)"
              >
                <b>{{ card.name }}</b>
                @if (card.what) {
                  <span class="what">{{ card.what }}</span>
                }
                @if (card.gain) {
                  <span class="gain">{{ card.gain }}</span>
                }
              </app-choice-card>
            }
          </div>
        </div>
      }
    </app-choice-dialog>
  `,
  styleUrl: '../hub/choice-cards.css',
  styles: `
    h3 {
      margin: 0.75rem 0 0.5rem;
      font-size: 1rem;
      line-height: 1.4;
    }

    [role='group']:first-child h3 {
      margin-top: 0;
    }

    /* Smaller than in the hub, because all sections are in one dialog. */
    .cards {
      --card-padding: 0.625rem 0.75rem;
      grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
      gap: 0.5rem;
    }

    .what {
      color: rgb(var(--ui-light) / 80%);
    }

    .gain {
      margin-top: auto;
    }
  `,
})
export class PlayTestDialog {
  protected readonly texts = inject(Texts);
  readonly scenario = input.required<Scenario>();
  /** What the mission is called. */
  readonly heading = input.required<string>();
  /** What the choice starts with. */
  readonly first = input.required<PlayTestState>();
  readonly confirmed = output<PlayTestState>();
  readonly left = output();

  protected readonly state = linkedSignal(() => this.first());

  /** The building is first, because it changes what the sections below it offer. */
  protected readonly sections = computed(() => {
    const scenario = this.scenario();
    const state = this.state();
    const options = playTestOptionsOf(scenario, state);
    const { texts } = this;
    const all: { id: string; name: string; none: Card; cards: Card[] }[] = [
      {
        id: 'building',
        // Only where there is room for two can one be upgraded.
        name: texts.text(options.upgrades.length > 0 ? 'playTest.buildings' : 'playTest.building'),
        none: this.none(
          'building',
          state.buildings.length === 0,
          withoutPlayTestBuildings(scenario, state),
        ),
        cards: [
          ...options.buildings.map((id) => ({
            testId: `play-test-${id}`,
            name: texts.text(`hub.build.${id}.name`),
            picked: state.buildings.includes(id),
            next: withPlayTestBuilding(scenario, state, id),
          })),
          ...options.upgrades.map((id) => ({
            testId: `play-test-upgrade-${id}`,
            name: texts.text('hub.build.upgradeOf', {
              building: texts.text(`hub.build.${id}.name`),
            }),
            picked: state.upgrades.includes(id),
            next: withPlayTestUpgrade(scenario, state, id),
          })),
        ],
      },
      {
        id: 'research',
        name: texts.text('playTest.research'),
        none: this.none('research', state.research.length === 0, { ...state, research: [] }),
        cards: options.research.map((id) => ({
          testId: `play-test-${id}`,
          name: texts.text(`hub.research.${id}.name`),
          what: texts.text(`hub.research.${id}.what`),
          gain: texts.text('hub.research.gain', gainOf(id, texts)),
          picked: state.research.includes(id),
          next: withPlayTestResearch(scenario, state, id),
        })),
      },
      {
        id: 'boost',
        name: texts.text('playTest.boost'),
        none: this.none('boost', !state.boost, withPlayTestBoost(state, null)),
        cards: options.boosts.map((id) => ({
          testId: `play-test-${id}`,
          name: texts.text(`hub.game.${id}.name`),
          // An upgrade makes it stronger.
          what: texts.text(`playTest.boosts.${id}`, {
            amount: boostAmountOf(boostsOf({ ...state, damaged: [] })[id], texts),
          }),
          picked: state.boost === id,
          next: withPlayTestBoost(state, id),
        })),
      },
    ];
    return all
      .filter(({ cards }) => cards.length > 0)
      .map(({ none, cards, ...section }) => ({ ...section, cards: [none, ...cards] }));
  });

  private none(section: string, picked: boolean, next: PlayTestState): Card {
    return {
      testId: `play-test-no-${section}`,
      name: this.texts.text('playTest.none'),
      picked,
      next,
    };
  }
}
