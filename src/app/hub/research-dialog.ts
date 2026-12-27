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
  buildingHealthOf,
  flareDamageOf,
  fuelProducedBy,
  harvesterLoadOf,
  shotDamageOf,
  unitHealthOf,
  waterPerPumpOf,
  type WithBonuses,
} from '../../game/bonuses';
import { type ResearchBuilding, type BasicResearch, RESEARCH } from '../../game/campaign/visit';
import { VALUES } from '../../game/values';
import { Texts } from '../i18n/texts';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';

/** What each research changes, as the game itself has it. */
const VALUE_OF: Readonly<Record<BasicResearch, (state: WithBonuses) => number>> = {
  flareProtection: (state) => flareDamageOf(state, 'blue'),
  strongerWalls: (state) => buildingHealthOf(state, 'wall', 'blue'),
  tougherInfantry: (state) => unitHealthOf(state, 'rifleInfantry', 'blue'),
  sharperInfantry: (state) => shotDamageOf(state, 'rifleInfantry', 'blue'),
  strongerTurrets: (state) =>
    shotDamageOf(state, 'gunTurret', 'blue') / VALUES.weapons.gunTurret.timeBetweenShots,
  productivePlants: (state) => fuelProducedBy(state, 'fuelPlant', 'blue'),
  largerLoads: (state) => harvesterLoadOf(state, 'blue'),
  fasterPumps: (state) => waterPerPumpOf(state, 'blue'),
};
/** Those that differ between types of infantry, so that only a share of them says it for all. */
const AS_SHARE: ReadonlySet<BasicResearch> = new Set(['tougherInfantry', 'sharperInfantry']);

/** The value that a research changes, without it and with it, as text (AC-HUB-006.1). */
export function gainOf(research: BasicResearch, texts: Texts): { from: string; to: string } {
  const from = VALUE_OF[research]({ bonuses: [] });
  const to = VALUE_OF[research]({ bonuses: [research] });
  return AS_SHARE.has(research)
    ? { from: texts.percent(1), to: texts.percent(to / from) }
    : { from: texts.number(from), to: texts.number(to) };
}

const ICONS: Readonly<Record<BasicResearch, string>> = {
  flareProtection:
    'M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5',
  strongerWalls: 'M3 6h18v12H3zM3 12h18M9 6v6M15 6v6M12 12v6M6 12v6M18 12v6',
  tougherInfantry: 'M3 12h4l2-6 4 12 3-8 1 2h4',
  sharperInfantry: 'M12 5a7 7 0 1 0 .01 0M12 2v6M12 16v6M2 12h6M16 12h6',
  strongerTurrets: 'M4 20h12M6 20v-6h8v6M10 14V9h10M10 9H7v5',
  productivePlants: 'M13 2 5 14h6l-1 8 9-13h-7z',
  largerLoads: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  fasterPumps: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
};

/** Chooses the research of this visit (REQ-HUB-006). */
@Component({
  selector: 'app-research-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChoiceCard, ChoiceDialog],
  template: `
    <app-choice-dialog
      [heading]="texts.text('hub.research.title')"
      [lead]="texts.text('hub.research.lead')"
      [note]="texts.text('hub.choice.changeable')"
      [cancel]="texts.text('hub.choice.cancel')"
      [confirm]="texts.text('hub.research.confirm')"
      [ready]="picked() !== null"
      (confirmed)="confirm()"
      (left)="left.emit()"
    >
      @for (group of groups(); track group.name) {
        @if (headed()) {
          <h3>{{ group.name }}</h3>
        }
        <div class="cards">
          @for (card of group.cards; track card.id) {
            <app-choice-card
              [testId]="'research-' + card.id"
              [picked]="picked() === card.id"
              (chosen)="picked.set(card.id)"
            >
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path [attr.d]="card.icon" />
              </svg>
              <b>{{ card.name }}</b>
              <span class="what">{{ card.what }}</span>
              <span class="gain" aria-hidden="true">
                {{ card.from }}
                <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                <strong>{{ card.to }}</strong>
              </span>
              <span class="spoken">{{ card.gain }}</span>
            </app-choice-card>
          }
        </div>
      }
    </app-choice-dialog>
  `,
  styleUrl: './choice-cards.css',
  styles: `
    h3 {
      margin: 0.75rem 0 0.5rem;
      font-size: 1rem;
      line-height: 1.4;
    }

    h3:first-child {
      margin-top: 0;
    }

    .icon {
      width: 34px;
      height: 34px;
      color: var(--ui-goal);
      stroke-width: 1.75;
    }

    .what,
    .gain {
      color: rgb(var(--ui-light) / 80%);
    }

    .gain {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      font-variant-numeric: tabular-nums;
    }

    .gain svg {
      width: 18px;
      height: 18px;
    }

    .gain strong {
      color: var(--ui-done);
      font-size: 1.25rem;
    }

    /* For screen readers only. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    /* On a small screen the icon is beside the text. */
    @media (max-width: 35rem), (max-height: 30rem) {
      .cards {
        --card-padding: 0.75rem 0.75rem 0.75rem 3.75rem;
      }

      .icon {
        position: absolute;
        top: 0.875rem;
        left: 0.875rem;
      }
    }
  `,
})
export class ResearchDialog {
  protected readonly texts = inject(Texts);
  /** What can be chosen, also what was chosen before in this visit (AC-HUB-006.2). */
  readonly offered = input.required<readonly BasicResearch[]>();
  /** What was chosen before in this visit. */
  readonly current = input.required<BasicResearch | null>();
  readonly confirmed = output<BasicResearch>();
  readonly left = output();

  protected readonly picked = linkedSignal(() => this.current());

  /** One for what needs no building, and one for each building. */
  protected readonly groups = computed(() => {
    const buildings = new Set(this.offered().map((id) => RESEARCH[id]));
    return [...buildings].map((building) => ({
      building,
      name: this.nameOf(building),
      cards: this.offered()
        .filter((id) => RESEARCH[id] === building)
        .map((id) => {
          const gain = gainOf(id, this.texts);
          return {
            id,
            icon: ICONS[id],
            name: this.texts.text(`hub.research.${id}.name`),
            what: this.texts.text(`hub.research.${id}.what`),
            ...gain,
            gain: this.texts.text('hub.research.gain', gain),
          };
        }),
    }));
  });
  /** What needs no building has a heading only beside others. */
  protected readonly headed = computed(() => this.groups().some(({ building }) => building));

  protected confirm(): void {
    const picked = this.picked();
    if (picked) this.confirmed.emit(picked);
  }

  private nameOf(building: ResearchBuilding | null): string {
    return this.texts.text(building ? `hub.build.${building}.name` : 'hub.research.general');
  }
}
