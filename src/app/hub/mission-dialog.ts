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
  type CampaignMission,
  type ChoiceMission,
  isAtWar,
  isChoiceMission,
  isFieldManager,
  isTheirCityNext,
  isTurnedDownForGood,
} from '../../game/campaign/missions';
import type { HubBuilding } from '../../game/campaign/visit';
import { nameInSentenceKey } from '../hud/names';
import { type TextKey, Texts } from '../i18n/texts';
import { BeltMap } from './belt-map';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';
import { InformantList } from './informant-list';
import type { NextMission } from './next-mission';

const ICONS = {
  sun: 'M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5',
  paw: 'M12 12c-3 0-5 3-5 5s2 3 5 3 5-1 5-3-2-5-5-5zM6 10v.01M10 6v.01M14 6v.01M18 10v.01',
  clock: 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
  flag: 'M6 21V4h12l-3 4 3 4H6',
} as const;

/** What a card says about its mission, apart from the name. */
interface Card {
  goal: TextKey;
  /** What to expect. */
  expect: readonly { icon: keyof typeof ICONS; text: TextKey }[];
  /** What has changed when it comes back. The last four never do. */
  harder?: TextKey;
  /** What it costs to turn it down now, for a player with a building that stands (AC-HUB-012.2). */
  cost?: TextKey;
}

const CARDS: Readonly<Record<ChoiceMission, Card>> = {
  hotEdge: {
    goal: 'hub.missions.hotEdge.goal',
    expect: [
      { icon: 'sun', text: 'hub.missions.hotEdge.flares' },
      { icon: 'flag', text: 'hub.missions.hotEdge.enemy' },
    ],
    harder: 'hub.missions.hotEdge.harder',
  },
  darkEdge: {
    goal: 'hub.missions.darkEdge.goal',
    expect: [
      { icon: 'paw', text: 'hub.missions.darkEdge.wildlife' },
      { icon: 'flag', text: 'hub.missions.darkEdge.enemy' },
    ],
    harder: 'hub.missions.darkEdge.harder',
  },
  collateral: {
    goal: 'hub.missions.collateral.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.collateral.enemy' },
      { icon: 'sun', text: 'hub.missions.collateral.flares' },
    ],
    harder: 'hub.missions.collateral.harder',
  },
  hostileTakeover: {
    goal: 'hub.missions.hostileTakeover.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.hostileTakeover.enemy' },
      { icon: 'paw', text: 'hub.missions.hostileTakeover.wildlife' },
      { icon: 'sun', text: 'hub.missions.hostileTakeover.flares' },
    ],
    harder: 'hub.missions.hostileTakeover.harder',
  },
  runOnTheBank: {
    goal: 'hub.missions.runOnTheBank.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.runOnTheBank.enemy' },
      { icon: 'sun', text: 'hub.missions.runOnTheBank.flares' },
    ],
    harder: 'hub.missions.runOnTheBank.harder',
    cost: 'hub.missions.runOnTheBank.cost',
  },
  assetRecovery: {
    goal: 'hub.missions.assetRecovery.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.assetRecovery.enemy' },
      { icon: 'paw', text: 'hub.missions.assetRecovery.wildlife' },
      { icon: 'sun', text: 'hub.missions.assetRecovery.flares' },
    ],
    harder: 'hub.missions.assetRecovery.harder',
  },
  bigStrike: {
    goal: 'hub.missions.bigStrike.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.bigStrike.enemy' },
      { icon: 'paw', text: 'hub.missions.bigStrike.wildlife' },
      { icon: 'sun', text: 'hub.missions.bigStrike.flares' },
    ],
  },
  shortSupply: {
    goal: 'hub.missions.shortSupply.goal',
    expect: [
      { icon: 'flag', text: 'hub.missions.shortSupply.enemy' },
      { icon: 'paw', text: 'hub.missions.shortSupply.wildlife' },
      { icon: 'sun', text: 'hub.missions.shortSupply.flares' },
    ],
  },
  shockTreatment: {
    goal: 'hub.missions.shockTreatment.goal',
    expect: [
      { icon: 'clock', text: 'hub.missions.shockTreatment.length' },
      { icon: 'sun', text: 'hub.missions.shockTreatment.flares' },
    ],
  },
  throughTheGardens: {
    goal: 'hub.missions.throughTheGardens.goal',
    expect: [
      { icon: 'clock', text: 'hub.missions.throughTheGardens.length' },
      { icon: 'flag', text: 'hub.missions.throughTheGardens.enemy' },
      { icon: 'paw', text: 'hub.missions.throughTheGardens.wildlife' },
      { icon: 'sun', text: 'hub.missions.throughTheGardens.flares' },
    ],
  },
};

/**
 * Chooses the next mission where there is more than one (REQ-HUB-009), and leads to its briefing.
 * A mission whose briefing was heard to the end can start without it (AC-HUB-003.2).
 */
@Component({
  selector: 'app-mission-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BeltMap, ChoiceCard, ChoiceDialog, InformantList],
  template: `
    <app-choice-dialog
      [heading]="texts.text('hub.missions.title')"
      [lead]="texts.text(lead())"
      [cancel]="texts.text('hub.missions.back')"
      [other]="seen() ? texts.text('hub.missions.briefing') : undefined"
      [confirm]="texts.text(seen() ? 'hub.startMission' : 'hub.missions.briefing')"
      [ready]="picked() !== undefined"
      (confirmed)="confirm()"
      (otherChosen)="hear()"
      (left)="left.emit()"
    >
      <div class="cards">
        @for (card of cards(); track card.id) {
          <app-choice-card
            [testId]="'mission-' + card.id"
            [picked]="picked()?.mission === card.id"
            (chosen)="pickedId.set(card.id)"
          >
            <app-belt-map [mission]="card.id" [won]="held()" [war]="war()" />
            <b>{{ card.name }}</b>
            <span class="goal">{{ card.goal }}</span>
            <span class="expect">
              @for (one of card.expect; track one.text) {
                <span>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="one.icon" /></svg>
                  {{ one.text }}
                </span>
              }
            </span>
            @if (card.harder) {
              <span class="notable">{{ card.harder }}</span>
            }
            @if (card.cost) {
              <span class="notable" data-testid="mission-cost">{{ card.cost }}</span>
            }
            @if (card.forces; as forces) {
              <app-informant-list [forces]="forces" />
            }
          </app-choice-card>
        }
      </div>
    </app-choice-dialog>
  `,
  styleUrl: './choice-cards.css',
  styles: `
    app-choice-dialog {
      --width: 53.75rem;
    }

    .cards {
      --card-padding: 0 0 0.875rem;
    }

    b,
    .goal,
    .expect,
    .notable,
    app-informant-list {
      margin: 0 0.875rem;
    }

    .expect {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.875rem;
    }

    .expect span {
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }

    .expect svg {
      width: 18px;
      height: 18px;
      color: var(--ui-goal);
    }

    .notable {
      color: var(--ui-goal);
    }
  `,
})
export class MissionDialog {
  protected readonly texts = inject(Texts);
  /** The missions to choose from. */
  readonly offered = input.required<readonly NextMission[]>();
  /** The one that is picked when the dialog opens, for a player who comes back from its briefing. */
  readonly current = input.required<CampaignMission | null>();
  /** The missions that were won before. */
  readonly won = input.required<readonly CampaignMission[]>();
  /** The hub building that an attack on the city damages if the player goes elsewhere. Null for none. */
  readonly atRisk = input.required<HubBuilding | null>();
  /** The player wants to hear the briefing of this one, or starts it without that. */
  readonly briefed = output<NextMission>();
  readonly started = output<NextMission>();
  readonly left = output();

  protected readonly pickedId = linkedSignal(() => this.current());
  protected readonly picked = computed(() =>
    this.offered().find(({ mission }) => mission === this.pickedId()),
  );
  protected readonly seen = computed(() => this.picked()?.seen ?? false);
  protected readonly war = computed(() => isAtWar(this.won()));
  protected readonly lead = computed((): TextKey => {
    const won = this.won();
    if (isTheirCityNext(won)) return 'hub.missions.leadCity';
    if (isTurnedDownForGood(won)) return 'hub.missions.leadLast';
    if (this.offered().some(({ harder }) => harder)) return 'hub.missions.leadAgain';
    if (isFieldManager(won)) return 'hub.missions.leadOn';
    return this.war() ? 'hub.missions.leadWar' : 'hub.missions.lead';
  });
  protected readonly held = computed(() => this.won().filter(isChoiceMission));
  /** What it is called in the middle of a sentence. */
  private readonly atRiskName = computed(() => {
    const building = this.atRisk();
    return building && this.texts.text(nameInSentenceKey(building));
  });
  protected readonly cards = computed(() =>
    this.offered().flatMap(({ mission, name, harder, forces }) => {
      // The missions of the tutorial come alone (AC-HUB-003.3), and have no card.
      if (!isChoiceMission(mission)) return [];
      const card = CARDS[mission];
      const change = harder && card.harder;
      const building = this.atRiskName();
      return {
        id: mission,
        name: this.texts.text(name),
        goal: this.texts.text(card.goal),
        expect: card.expect.map(({ icon, text }) => ({
          icon: ICONS[icon],
          text: this.texts.text(text),
        })),
        harder: change ? this.texts.text(change) : undefined,
        cost: card.cost && building ? this.texts.text(card.cost, { building }) : undefined,
        forces,
      };
    }),
  );

  protected confirm(): void {
    const picked = this.picked();
    if (picked?.seen) this.started.emit(picked);
    else this.hear();
  }

  protected hear(): void {
    const picked = this.picked();
    if (picked) this.briefed.emit(picked);
  }
}
