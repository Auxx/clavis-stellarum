import { ChangeDetectionStrategy, Component, Injectable, signal } from '@angular/core';
import { type Forces, forcesOf } from '../../game/campaign/forces';
import { type CampaignMission, missionsAfter } from '../../game/campaign/missions';
import { COLLATERAL } from '../../game/scenarios/collateral';
import type { Scenario, ScenarioBuilding, ScenarioUnit } from '../../game/scenarios/scenario';
import type { StoryKey } from '../../game/story/dialogue';
import type { BuildingType, RaidForce, UnitType } from '../../game/values';
import { type TextKey, type TextParams, Texts } from '../i18n/texts';
import { MissionDialog } from './mission-dialog';
import type { NextMission } from './next-mission';

/** Whether the address asks for this page, with `?choice`. */
export const asksForChoice = (search: string): boolean => new URLSearchParams(search).has('choice');

/** The names of the missions that have no dialogue yet. */
const NAMES: Readonly<Record<string, string>> = {
  'hostileTakeover.name': 'Hostile takeover',
  'runOnTheBank.name': 'Run on the bank',
};

@Injectable()
class TextsWithNames extends Texts {
  override text(key: TextKey, params?: TextParams): string {
    return NAMES[key] ?? super.text(key, params);
  }
}

const NONE: RaidForce = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
const many = <Type>(count: number, type: Type) => Array<Type>(count).fill(type);

/** A scenario with as much in it as docs/requirements/values.md has for the mission. */
function standIn(
  faction: 'red' | 'green',
  units: readonly (UnitType | 'deployedMech')[],
  buildings: readonly BuildingType[],
  more: Pick<Scenario, 'sends' | 'harvestingDrawsPacks' | 'flaresHurtUnits'>,
): Scenario {
  return {
    name: 'standIn',
    map: COLLATERAL.map,
    units: units.map((type): ScenarioUnit =>
      type === 'deployedMech'
        ? { type: 'mech', deployed: true, faction, dx: 0, dy: 0 }
        : { type, faction, dx: 0, dy: 0 },
    ),
    buildings: buildings.map((type): ScenarioBuilding => ({ type, faction, dx: 0, dy: 0 })),
    ...more,
  };
}

const STAND_INS: Readonly<Partial<Record<CampaignMission, Scenario>>> = {
  hostileTakeover: standIn(
    'green',
    [
      ...many(10, 'augmentedTrooper' as const),
      ...many(4, 'rocketInfantry' as const),
      ...many(6, 'tamedBeast' as const),
      ...many(3, 'mainTank' as const),
    ],
    [
      'campCentre',
      ...many(3, 'fuelPlant' as const),
      ...many(3, 'waterPump' as const),
      'barracks',
      'vehicleFactory',
      'geneClinic',
      ...many(4, 'gunTurret' as const),
    ],
    {
      harvestingDrawsPacks: true,
      sends: {
        raid: { ...NONE, augmentedTrooper: 2, rocketInfantry: 1, tamedBeast: 2 },
        waves: many(2, {
          ...NONE,
          augmentedTrooper: 3,
          rocketInfantry: 2,
          tamedBeast: 3,
          mainTank: 1,
        }),
      },
    },
  ),
  runOnTheBank: standIn('green', [], [], {
    flaresHurtUnits: true,
    sends: {
      waves: [
        { ...NONE, tamedBeast: 4 },
        { ...NONE, augmentedTrooper: 2, tamedBeast: 4 },
        { ...NONE, augmentedTrooper: 1, rocketInfantry: 1, tamedBeast: 5, mainTank: 1 },
        { ...NONE, augmentedTrooper: 2, rocketInfantry: 2, tamedBeast: 6 },
        { ...NONE, augmentedTrooper: 2, tamedBeast: 4, mainTank: 1, chimera: 1 },
      ],
    },
  }),
  collateral: standIn(
    'red',
    [
      ...many(5, 'rifleInfantry' as const),
      ...many(4, 'rocketInfantry' as const),
      ...many(2, 'scoutVehicle' as const),
      ...many(2, 'mainTank' as const),
      ...many(2, 'deployedMech' as const),
    ],
    ['broadcastTower', 'fuelPlant', ...many(5, 'gunTurret' as const), ...many(5, 'wall' as const)],
    {
      flaresHurtUnits: true,
      sends: {
        raid: { rifleInfantry: 2, rocketInfantry: 1, scoutVehicle: 1, mainTank: 1 },
        waves: many(3, { rifleInfantry: 3, rocketInfantry: 2, mainTank: 2 }),
      },
    },
  ),
};

/** The ways to the two choices of mission 6 (D-56.1). */
const WAYS = {
  collateral: ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'collateral'],
  edges: ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'darkEdge'],
} as const satisfies Record<string, readonly CampaignMission[]>;

/** The choice after a way, with what the informant knows of each mission if there is one. */
function choiceAfter(won: readonly CampaignMission[], informant: boolean): NextMission[] {
  return missionsAfter(won).map((offered) => {
    const scenario = STAND_INS[offered.mission];
    const forces: Forces | undefined = informant && scenario ? forcesOf(scenario) : undefined;
    const name = `${offered.mission}.name` as StoryKey;
    return { ...offered, name, briefing: [], seen: false, forces };
  });
}

/**
 * A page for looking at the choice of mission 6 before its missions are in the game, with made-up
 * scenarios. Like the development scenarios, it is in the development build and in previews of pull
 * requests (D-10.5), and not in the production build. It goes once a campaign gets there.
 */
@Component({
  selector: 'app-dev-mission-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionDialog],
  providers: [{ provide: Texts, useClass: TextsWithNames }],
  template: `
    @for (choice of choices; track choice.id) {
      <button
        type="button"
        class="button"
        [attr.data-testid]="'open-' + choice.id"
        (click)="open.set(choice)"
      >
        {{ choice.title }}
      </button>
    }
    @if (open(); as choice) {
      <app-mission-dialog
        [offered]="choice.offered"
        [won]="choice.won"
        [current]="null"
        [hasBuilding]="true"
        (briefed)="open.set(undefined)"
        (left)="open.set(undefined)"
      />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-content: start;
      gap: 0.5rem;
      padding: calc(0.5rem + var(--safe-top)) 0.5rem;
    }
  `,
})
export class DevMissionChoice {
  protected readonly choices = [
    { id: 'collateral', title: 'After Collateral', way: WAYS.collateral, informant: false },
    {
      id: 'collateral-informant',
      title: 'After Collateral, with the informant',
      way: WAYS.collateral,
      informant: true,
    },
    { id: 'edges', title: 'After both edges', way: WAYS.edges, informant: false },
    {
      id: 'edges-informant',
      title: 'After both edges, with the informant',
      way: WAYS.edges,
      informant: true,
    },
  ].map(({ way, informant, ...choice }) => ({
    ...choice,
    won: way,
    offered: choiceAfter(way, informant),
  }));
  protected readonly open = signal<(typeof this.choices)[number] | undefined>(undefined);
}
