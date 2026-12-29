import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import type { HubBuilding } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { BuildingPicture } from './building-picture';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';

/** What can be done to a building in a visit. */
type Build = 'new' | 'upgrade' | 'rebuild';

const CONFIRM = {
  new: 'hub.build.confirm',
  upgrade: 'hub.build.confirmUpgrade',
  rebuild: 'hub.build.confirmRebuild',
} as const satisfies Record<Build, string>;

/**
 * Chooses what is built in this visit: a damaged building again, a new one or an upgrade
 * (REQ-HUB-007, 010 and 013).
 */
@Component({
  selector: 'app-build-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuildingPicture, ChoiceCard, ChoiceDialog],
  template: `
    <app-choice-dialog
      [class.wide]="cards().length > 3"
      [heading]="texts.text('hub.build.title')"
      [lead]="texts.text(lead())"
      [note]="texts.text('hub.choice.changeable')"
      [cancel]="texts.text('hub.choice.cancel')"
      [confirm]="texts.text(confirmText())"
      [ready]="picked() !== null"
      (confirmed)="confirm()"
      (left)="left.emit()"
    >
      <div class="cards">
        @for (card of cards(); track card.id) {
          <app-choice-card
            [testId]="'build-' + card.id"
            [picked]="picked() === card.id"
            (chosen)="picked.set(card.id)"
          >
            <app-building-picture [building]="card.id" [upgraded]="card.showsUpgrade" />
            <span class="kind">{{ card.kind }}</span>
            <b>{{ card.name }}</b>
            @for (gain of card.gains; track gain) {
              <span class="gain">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                {{ gain }}
              </span>
            }
          </app-choice-card>
        }
      </div>
    </app-choice-dialog>
  `,
  styleUrl: './choice-cards.css',
  styles: `
    /* Four cards side by side. */
    .wide {
      --width: 62rem;
    }

    .cards {
      --card-padding: 0 0 0.875rem;
    }

    .kind,
    b,
    .gain {
      margin: 0 0.875rem;
    }

    .kind {
      margin-bottom: -0.375rem;
      color: rgb(var(--ui-light) / 80%);
      font-size: 0.8125rem;
    }

    .gain {
      display: flex;
      gap: 0.5rem;
    }

    .gain svg {
      width: 20px;
      height: 20px;
      color: var(--ui-done);
    }
  `,
})
export class BuildDialog {
  protected readonly texts = inject(Texts);
  /** The new buildings that can be chosen, also what was chosen before in this visit. */
  readonly offered = input.required<readonly HubBuilding[]>();
  /** The same for the finished buildings that can be upgraded. */
  readonly upgrades = input.required<readonly HubBuilding[]>();
  /** The same for the damaged ones. None is in two of the three. */
  readonly rebuilds = input.required<readonly HubBuilding[]>();
  /** The buildings with a finished upgrade, which comes back with them (AC-HUB-013.2). */
  readonly upgraded = input.required<readonly HubBuilding[]>();
  /** What was chosen before in this visit, whatever is done to it. */
  readonly current = input.required<HubBuilding | null>();
  readonly confirmed = output<HubBuilding>();
  readonly left = output();

  protected readonly picked = linkedSignal(() => this.current());
  protected readonly lead = computed(() => {
    if (this.rebuilds().length > 0) return 'hub.build.leadRebuilds' as const;
    return this.upgrades().length > 0 ? 'hub.build.leadUpgrades' : 'hub.build.lead';
  });
  protected readonly confirmText = computed(
    () => CONFIRM[this.cards().find(({ id }) => id === this.picked())?.build ?? 'new'],
  );
  protected readonly cards = computed(() => [
    ...this.rebuilds().map((id) => this.cardOf(id, 'rebuild')),
    ...this.offered().map((id) => this.cardOf(id, 'new')),
    ...this.upgrades().map((id) => this.cardOf(id, 'upgrade')),
  ]);

  /** Says what it is and what it adds or brings back (AC-HUB-010.4, 013.4). */
  private cardOf(id: HubBuilding, build: Build) {
    const { texts } = this;
    const withUpgrade = build === 'rebuild' && this.upgraded().includes(id);
    const gains = [
      ...(build === 'upgrade' ? [] : [`hub.build.${id}.adds` as const]),
      ...(build === 'upgrade' || withUpgrade ? [`hub.build.${id}.upgrade` as const] : []),
    ];
    return {
      id,
      build,
      showsUpgrade: build === 'upgrade' || withUpgrade,
      kind: texts.text(withUpgrade ? 'hub.build.rebuildWithUpgrade' : `hub.build.${build}`),
      name: texts.text(`hub.build.${id}.name`),
      gains: gains.flatMap((gain) => [texts.text(`${gain}.first`), texts.text(`${gain}.second`)]),
    };
  }

  protected confirm(): void {
    const picked = this.picked();
    if (picked) this.confirmed.emit(picked);
  }
}
