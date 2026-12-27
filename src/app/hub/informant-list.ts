import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Amount, Forces, ForceType } from '../../game/campaign/forces';
import type { BuildingType } from '../../game/values';
import { nameInSentenceKey } from '../hud/names';
import { Texts } from '../i18n/texts';

/** What the informant knows of a mission, for its card (AC-HUB-011.4). It is in a button, so it has only spans. */
@Component({
  selector: 'app-informant-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="title">{{ texts.text('hub.informant.title') }}</span>
    @for (row of rows(); track row.id) {
      <span class="row" [attr.data-row]="row.id">
        <span class="label">{{ row.label }}</span>
        <!-- For a screen reader, which reads the card in one go. -->
        <span class="spoken">: </span>
        <span>{{ row.text }}</span>
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding-top: 0.5rem;
      border-top: 1px solid rgb(var(--ui-light) / 20%);
      font-size: 0.875rem;
      line-height: 1.3;
    }

    .title {
      font-weight: 700;
    }

    .row {
      display: grid;
      grid-template-columns: 5.5rem minmax(0, 1fr);
      gap: 0.5rem;
    }

    .label {
      color: rgb(var(--ui-light) / 70%);
    }

    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class InformantList {
  protected readonly texts = inject(Texts);
  readonly forces = input.required<Forces>();

  /** Only what there is, except that no wildlife is worth knowing too. */
  protected readonly rows = computed(() => {
    const { units, buildings, raid, waves, animals, packs, flares } = this.forces();
    const { texts } = this;
    const wildlife = [
      ...this.amounts(animals),
      ...(packs ? [texts.text('hub.informant.packs')] : []),
    ];
    return [
      {
        id: 'units',
        label: texts.text('hub.informant.units'),
        text: texts.list(this.amounts(units)),
      },
      {
        id: 'buildings',
        label: texts.text('hub.informant.buildings'),
        text: texts.list(this.amounts(buildings)),
      },
      { id: 'raid', label: texts.text('hub.informant.raid'), text: texts.list(this.amounts(raid)) },
      {
        id: 'waves',
        label: texts.count('hub.informant.waves', waves.count),
        text: texts.list(this.amounts(waves.units)),
      },
      {
        id: 'wildlife',
        label: texts.text('hub.informant.wildlife'),
        text: texts.list(wildlife) || texts.text('hub.informant.noWildlife'),
      },
      {
        id: 'flares',
        label: texts.text('hub.informant.flares'),
        text: texts.text(`hub.informant.${flares}`),
      },
    ].filter(({ text }) => text !== '');
  });

  private amounts(amounts: readonly Amount<ForceType | BuildingType>[]): string[] {
    return amounts.map(({ type, count }) =>
      this.texts.text('hub.informant.amount', {
        count: this.texts.number(count),
        name: this.texts.text(
          type === 'deployedMech' ? 'hub.informant.deployedMech' : nameInSentenceKey(type),
        ),
      }),
    );
  }
}
