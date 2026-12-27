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

/** Chooses what is built in this visit: a new building or an upgrade (REQ-HUB-007, REQ-HUB-010). */
@Component({
  selector: 'app-build-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuildingPicture, ChoiceCard, ChoiceDialog],
  template: `
    <app-choice-dialog
      [class.wide]="cards().length > 3"
      [heading]="texts.text('hub.build.title')"
      [lead]="texts.text(upgrades().length > 0 ? 'hub.build.leadUpgrades' : 'hub.build.lead')"
      [note]="texts.text('hub.choice.changeable')"
      [cancel]="texts.text('hub.choice.cancel')"
      [confirm]="texts.text(upgrading() ? 'hub.build.confirmUpgrade' : 'hub.build.confirm')"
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
            <app-building-picture [building]="card.id" [upgraded]="card.isUpgrade" />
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
  /** The same for the finished buildings that can be upgraded. None is in both. */
  readonly upgrades = input.required<readonly HubBuilding[]>();
  /** What was chosen before in this visit, new or to be upgraded. */
  readonly current = input.required<HubBuilding | null>();
  readonly confirmed = output<HubBuilding>();
  readonly left = output();

  protected readonly picked = linkedSignal(() => this.current());
  protected readonly upgrading = computed(() => {
    const picked = this.picked();
    return picked !== null && this.upgrades().includes(picked);
  });
  protected readonly cards = computed(() => [
    ...this.offered().map((id) => this.cardOf(id, false)),
    ...this.upgrades().map((id) => this.cardOf(id, true)),
  ]);

  /** Says what it is and what it adds (AC-HUB-010.4). */
  private cardOf(id: HubBuilding, isUpgrade: boolean) {
    const { texts } = this;
    const adds = isUpgrade
      ? (`hub.build.${id}.upgrade` as const)
      : (`hub.build.${id}.adds` as const);
    return {
      id,
      isUpgrade,
      kind: texts.text(isUpgrade ? 'hub.build.upgrade' : 'hub.build.new'),
      name: texts.text(`hub.build.${id}.name`),
      gains: [texts.text(`${adds}.first`), texts.text(`${adds}.second`)],
    };
  }

  protected confirm(): void {
    const picked = this.picked();
    if (picked) this.confirmed.emit(picked);
  }
}
