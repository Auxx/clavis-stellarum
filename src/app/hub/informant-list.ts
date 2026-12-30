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
  `,
})
export class InformantList {
  protected readonly texts = inject(Texts);
  readonly forces = input.required<Forces>();

  /** Only what there is, except that no wildlife is worth knowing too. */
  protected readonly rows = computed(() => {
    const { texts } = this;
    const { units, buildings, raid, raidShrinks, takeBack, forGroup } = this.forces();
    const { drained, waves, animals, packs, rigPacks, flares } = this.forces();
    const { greatFlares, radarCallsGuards, gardenPacks } = this.forces();
    const wildlife = [
      ...this.amounts(animals),
      ...(packs ? [texts.text('hub.informant.packs')] : []),
      ...(rigPacks ? [texts.text('hub.informant.rigPacks')] : []),
      ...(gardenPacks > 0
        ? [texts.text('hub.informant.gardenPacks', { count: texts.number(gardenPacks) })]
        : []),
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
      {
        id: 'raid',
        label: texts.text(raidShrinks ? 'hub.informant.largestRaid' : 'hub.informant.raid'),
        text: texts.list(this.amounts(raid)),
      },
      {
        id: 'beforeGreatFlare',
        label: texts.text('hub.informant.beforeGreatFlare'),
        text: texts.list(this.amounts(greatFlares.before)),
      },
      {
        id: 'withGreatFlare',
        label: texts.text('hub.informant.withGreatFlare'),
        text: texts.list(this.amounts(greatFlares.each)),
      },
      {
        id: 'radar',
        label: texts.text('hub.informant.radar'),
        text: radarCallsGuards ? texts.text('hub.informant.callsGuards') : '',
      },
      {
        id: 'takeBack',
        label: texts.text('hub.informant.takeBack'),
        text: texts.list(this.amounts(takeBack)),
      },
      {
        id: 'forGroup',
        label: texts.text('hub.informant.forGroup'),
        text: texts.list(this.amounts(forGroup)),
      },
      {
        id: 'drained',
        label: texts.count('hub.informant.drained', drained.count),
        text: texts.list(this.amounts(drained.units)),
      },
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
