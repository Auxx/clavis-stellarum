import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type Type,
} from '@angular/core';
import { DIALOGUE } from '../../game/story/dialogue';
import type { CampaignSave, LoadedSave, SavedStatement } from './save';
import { SaveStore } from './save-store';

const FIRST_STATEMENT: SavedStatement = {
  mission: 'arrivalFee',
  oldBalance: 96_400,
  lines: [
    { text: 'Passage to Proxima b, one way', amount: 310_000 },
    { text: 'Pay', amount: -1_500 },
  ],
  newBalance: 404_900,
  seconds: 431.5,
  unitsLost: 1,
  enemiesDestroyed: 0,
};

const SECOND_STATEMENT: SavedStatement = {
  mission: 'firstInstalment',
  oldBalance: 404_900,
  lines: [
    { text: 'Equipment hire', amount: 12_600 },
    { text: 'Pay', amount: -2_000 },
  ],
  newBalance: 415_500,
  seconds: 702,
  unitsLost: 3,
  enemiesDestroyed: 14,
};

const AFTER_MISSION_1: CampaignSave = {
  nextMission: 'firstInstalment',
  statements: [FIRST_STATEMENT],
  conversationsRead: ['dietz'],
  briefingSeen: false,
};

const AFTER_MISSION_2: CampaignSave = {
  nextMission: 'foundation',
  statements: [FIRST_STATEMENT, SECOND_STATEMENT],
  conversationsRead: [],
  briefingSeen: false,
};

/**
 * A page for checking saving, until the game saves by itself. Like the development page of
 * conversations, it is in the development build and in previews of pull requests (D-10.5),
 * and not in the production build. It uses the same save as the game.
 */
@Component({
  selector: 'app-dev-save',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1>Saving</h1>
      <p>
        Status: <span data-testid="status">{{ loaded()?.status }}</span>
      </p>
      <p>
        Next mission: <span data-testid="next">{{ next() }}</span>
      </p>
      <button type="button" class="button" data-testid="save-1" (click)="save(afterMission1)">
        Save as after mission 1
      </button>
      <button type="button" class="button" data-testid="save-2" (click)="save(afterMission2)">
        Save as after mission 2
      </button>
      <button type="button" class="button" data-testid="load" (click)="load()">Load</button>
      @if (store.refused()) {
        <div role="alert" data-testid="refused">
          <p>Your browser refused to save. You can go on playing.</p>
          <button type="button" class="button" data-testid="refused-ok" (click)="store.told()">
            OK
          </button>
        </div>
      }
    </main>
  `,
  styles: `
    main {
      display: flex;
      flex-wrap: wrap;
      align-content: start;
      gap: 0.5rem;
      padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
    }

    h1,
    p,
    div {
      width: 100%;
      margin: 0;
      font-size: 1rem;
    }
  `,
})
class DevSave {
  protected readonly store = inject(SaveStore);
  protected readonly afterMission1 = AFTER_MISSION_1;
  protected readonly afterMission2 = AFTER_MISSION_2;
  protected readonly loaded = signal<LoadedSave | undefined>(undefined);
  protected readonly next = computed(() => {
    const loaded = this.loaded();
    const mission = loaded?.status === 'found' ? loaded.save.nextMission : null;
    return mission ? DIALOGUE[mission].name : '';
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loaded.set(await this.store.load());
  }

  /** Loads afterwards, to show what a later visit would find. */
  protected async save(save: CampaignSave): Promise<void> {
    await this.store.save(save);
    await this.load();
  }
}

/** The page that takes the place of the app, if the address asks for one. */
export function devSavePageFor(search: string): Type<unknown> | undefined {
  return new URLSearchParams(search).has('save') ? DevSave : undefined;
}
