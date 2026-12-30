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
  loadShareOf,
  overchargeSecondsOf,
  shotDamageOf,
  trainingSpeedOf,
  unitHealthOf,
  unitSpeedOf,
  waterPerPumpOf,
  type WithBonuses,
} from '../../game/bonuses';
import {
  ADVANCED_RESEARCH,
  RESEARCH,
  type Research,
  RESEARCH_BUILDINGS,
  type ResearchBuilding,
} from '../../game/campaign/visit';
import { VALUES } from '../../game/values';
import { Texts } from '../i18n/texts';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';

/** What each research changes, as the game itself has it. */
const VALUE_OF: Readonly<Record<Research, (state: WithBonuses) => number>> = {
  flareProtection: (state) => flareDamageOf(state, 'blue', 'ordinary'),
  strongerWalls: (state) => buildingHealthOf(state, 'wall', 'blue'),
  tougherInfantry: (state) => unitHealthOf(state, 'rifleInfantry', 'blue'),
  sharperInfantry: (state) => shotDamageOf(state, 'rifleInfantry', 'blue'),
  strongerTurrets: (state) =>
    shotDamageOf(state, 'gunTurret', 'blue') / VALUES.weapons.gunTurret.timeBetweenShots,
  productivePlants: (state) => fuelProducedBy(state, 'fuelPlant', 'blue'),
  largerLoads: (state) => harvesterLoadOf(state, 'blue'),
  fasterPumps: (state) => waterPerPumpOf(state, 'blue'),
  tougherVehicles: (state) => unitHealthOf(state, 'mainTank', 'blue'),
  fasterTraining: (state) => trainingSpeedOf(state, 'blue'),
  tougherBuildings: (state) => buildingHealthOf(state, 'barracks', 'blue'),
  longerOvercharge: (state) => overchargeSecondsOf(state, 'blue'),
  betterRefining: (state) => loadShareOf(state, 'blue'),
  fasterHarvesters: (state) => unitSpeedOf(state, 'harvester', 'blue'),
};
/** Those that differ between types of units or buildings, so that only a share says it for all. */
const AS_SHARE: ReadonlySet<Research> = new Set([
  'tougherInfantry',
  'sharperInfantry',
  'tougherVehicles',
  'fasterTraining',
  'tougherBuildings',
  'betterRefining',
]);

/** The value that a research changes, without it and with it, as text (AC-HUB-006.1). */
export function gainOf(research: Research, texts: Texts): { from: string; to: string } {
  const from = VALUE_OF[research]({ bonuses: [] });
  const to = VALUE_OF[research]({ bonuses: [research] });
  return AS_SHARE.has(research)
    ? { from: texts.percent(1), to: texts.percent(to / from) }
    : { from: texts.number(from), to: texts.number(to) };
}

const ICONS: Readonly<Record<Research, string>> = {
  flareProtection:
    'M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5',
  strongerWalls: 'M3 6h18v12H3zM3 12h18M9 6v6M15 6v6M12 12v6M6 12v6M18 12v6',
  tougherInfantry: 'M3 12h4l2-6 4 12 3-8 1 2h4',
  sharperInfantry: 'M12 5a7 7 0 1 0 .01 0M12 2v6M12 16v6M2 12h6M16 12h6',
  strongerTurrets: 'M4 20h12M6 20v-6h8v6M10 14V9h10M10 9H7v5',
  productivePlants: 'M13 2 5 14h6l-1 8 9-13h-7z',
  largerLoads: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  fasterPumps: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  tougherVehicles:
    'M5 15h14a2.500 2.500 0 0 1 0 5H5a2.500 2.500 0 0 1 0-5zM6 15v-3l2-3h6l2 3v3M15.500 11H22',
  fasterTraining: 'M9 5a3 3 0 1 0 .01 0M3 20v-2a6 6 0 0 1 11-3M14 20l3-3-3-3M18 20l3-3-3-3',
  tougherBuildings: 'M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6zM8.500 16v-5l3.500-2.500 3.500 2.500v5z',
  longerOvercharge: 'M13 2 6 13h5l-1 7 7-11h-5zM19 13v6M16 16h6',
  betterRefining: 'M4 4h16l-6 8v7l-4 2v-9zM7 8h10',
  fasterHarvesters:
    'M9 7h11v8H9zM12 15a2.500 2.500 0 1 0 .01 0M18 15a2.500 2.500 0 1 0 .01 0M2 8h4M1 12h5M2 16h4',
};

const isAdvanced = (id: Research): id is keyof typeof ADVANCED_RESEARCH =>
  Object.hasOwn(ADVANCED_RESEARCH, id);

/** Chooses the research of this visit (REQ-HUB-006, AC-HUB-010.3). */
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
  readonly offered = input.required<readonly Research[]>();
  /** What was chosen before in this visit. */
  readonly current = input.required<Research | null>();
  readonly confirmed = output<Research>();
  readonly left = output();

  protected readonly picked = linkedSignal(() => this.current());

  /** One for what needs no building, and for each building one, and one for its upgrade. */
  protected readonly groups = computed(() =>
    [null, ...RESEARCH_BUILDINGS].flatMap((building) => {
      const offered = this.offered().filter(
        (id) => (isAdvanced(id) ? ADVANCED_RESEARCH[id] : RESEARCH[id]) === building,
      );
      return [false, true].flatMap((upgraded) => {
        const ids = offered.filter((id) => isAdvanced(id) === upgraded);
        if (ids.length === 0) return [];
        const name = this.nameOf(building, upgraded);
        return { building, name, cards: ids.map((id) => this.cardOf(id)) };
      });
    }),
  );
  /** What needs no building has a heading only beside others. */
  protected readonly headed = computed(() => this.groups().some(({ building }) => building));

  protected confirm(): void {
    const picked = this.picked();
    if (picked) this.confirmed.emit(picked);
  }

  private cardOf(id: Research) {
    const gain = gainOf(id, this.texts);
    return {
      id,
      icon: ICONS[id],
      name: this.texts.text(`hub.research.${id}.name`),
      what: this.texts.text(`hub.research.${id}.what`),
      ...gain,
      gain: this.texts.text('hub.research.gain', gain),
    };
  }

  private nameOf(building: ResearchBuilding | null, upgraded: boolean): string {
    if (!building) return this.texts.text('hub.research.general');
    const name = this.texts.text(`hub.build.${building}.name`);
    return upgraded ? this.texts.text('hub.research.upgraded', { building: name }) : name;
  }
}
