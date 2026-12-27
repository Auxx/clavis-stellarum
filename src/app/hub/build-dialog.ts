import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import type { ResearchBuilding } from '../../game/campaign/visit';
import { Texts } from '../i18n/texts';
import { BuildingPicture } from './building-picture';
import { ChoiceCard } from './choice-card';
import { ChoiceDialog } from './choice-dialog';

/** Chooses the building of this visit (REQ-HUB-007). */
@Component({
  selector: 'app-build-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuildingPicture, ChoiceCard, ChoiceDialog],
  template: `
    <app-choice-dialog
      [heading]="texts.text('hub.build.title')"
      [lead]="texts.text('hub.build.lead')"
      [note]="texts.text('hub.choice.changeable')"
      [cancel]="texts.text('hub.choice.cancel')"
      [confirm]="texts.text('hub.build.confirm')"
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
            <app-building-picture [building]="card.id" />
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
    .cards {
      --card-padding: 0 0 0.875rem;
    }

    b,
    .gain {
      margin: 0 0.875rem;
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
  /** What can be chosen, also what was chosen before in this visit. */
  readonly offered = input.required<readonly ResearchBuilding[]>();
  /** What was chosen before in this visit. */
  readonly current = input.required<ResearchBuilding | null>();
  readonly confirmed = output<ResearchBuilding>();
  readonly left = output();

  protected readonly picked = linkedSignal(() => this.current());
  protected readonly cards = computed(() =>
    this.offered().map((id) => ({
      id,
      name: this.texts.text(`hub.build.${id}.name`),
      gains: [this.texts.text(`hub.build.${id}.research`), this.texts.text(`hub.build.${id}.more`)],
    })),
  );

  protected confirm(): void {
    const picked = this.picked();
    if (picked) this.confirmed.emit(picked);
  }
}
