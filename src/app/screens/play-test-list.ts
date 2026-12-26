import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  Injectable,
  InjectionToken,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Bonus } from '../../game/bonuses';
import {
  firstStateOf,
  type PlayTestState,
  progressWith,
} from '../../game/campaign/play-test-state';
import { bonusesOf } from '../../game/campaign/visit';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { Texts } from '../i18n/texts';
import { storyMissionNamed } from '../story/radio';
import { PlayTestDialog } from './play-test-dialog';

/** Whether the start screen leads to the play tests, which `?test` asks for (AC-APP-008.1). */
export const TEST_MODE = new InjectionToken<boolean>('TEST_MODE', {
  providedIn: 'root',
  factory: () => new URLSearchParams(window.location.search).has('test'),
});

/** What a development scenario is called in the list: `Unit gallery` for `unit-gallery`. */
export function playTestTitle({ name }: Scenario): string {
  return name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ');
}

/** A scenario to play outside the campaign. */
export interface PlayTest {
  scenario: Scenario;
  /** The research and boost that were chosen. Undefined where there is nothing to choose. */
  bonuses: readonly Bonus[] | undefined;
}

/**
 * What was chosen last for each mission, by the name of its scenario. It outlives the list, but not
 * the page (AC-APP-010.4).
 */
@Injectable({ providedIn: 'root' })
export class LastPlayTests {
  private readonly states = new Map<string, PlayTestState>();

  /** What the choice for this scenario starts with. Undefined if there is nothing to choose. */
  stateOf(scenario: Scenario): PlayTestState | undefined {
    return this.states.get(scenario.name) ?? firstStateOf(scenario);
  }

  keep(scenario: Scenario, state: PlayTestState): void {
    this.states.set(scenario.name, state);
  }
}

/**
 * Every mission and development scenario, to start one outside the campaign (REQ-APP-008). From
 * mission 3 on, a dialog first asks what the player has in it (REQ-APP-010). The real site has only
 * the missions (D-10.5).
 */
@Component({
  selector: 'app-play-test-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PlayTestDialog],
  template: `
    <main class="page">
      <h1>{{ texts.text('start.practice') }}</h1>
      <!-- Only this part scrolls, so that the way back is always there. -->
      <div class="lists">
        <h2>{{ texts.text('start.missions') }}</h2>
        <div class="list">
          @for (scenario of missions; track scenario.name) {
            <button
              type="button"
              class="button"
              [attr.data-testid]="'play-' + scenario.name"
              (click)="pick(scenario)"
            >
              {{ missionTitle(scenario) }}
            </button>
          }
        </div>
        @if (playTests.length > 0) {
          <h2>{{ texts.text('start.playTests') }}</h2>
          <div class="list">
            @for (scenario of playTests; track scenario.name) {
              <button
                type="button"
                class="button"
                [attr.data-testid]="'play-' + scenario.name"
                (click)="pick(scenario)"
              >
                {{ titleOf(scenario) }}
              </button>
            }
          </div>
        }
      </div>
      <button #back type="button" class="button" data-testid="play-back" (click)="left.emit()">
        {{ texts.text('start.back') }}
      </button>
    </main>
    @if (choosing(); as choice) {
      <app-play-test-dialog
        [scenario]="choice.scenario"
        [heading]="missionTitle(choice.scenario)"
        [first]="choice.first"
        (confirmed)="start(choice.scenario, $event)"
        (left)="choosing.set(undefined)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .page {
      overflow: hidden;
    }

    .lists {
      box-sizing: border-box;
      width: 100%;
      max-width: 48rem;
      min-height: 0;
      /* Room for the ring round the button with the focus. */
      padding: 4px;
      overflow-y: auto;
      touch-action: pan-y;
    }

    h2 {
      margin: 0.75rem 0 0.5rem;
      font-size: 1rem;
    }

    h2:first-child {
      margin-top: 0;
    }

    .list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
      gap: 0.5rem;
    }

    .list .button {
      min-width: 0;
      padding-inline: 0.5rem;
    }
  `,
})
export class PlayTestList {
  readonly picked = output<PlayTest>();
  readonly left = output();

  protected readonly texts = inject(Texts);
  protected readonly missions = Object.values(SCENARIOS);
  protected readonly playTests = Object.values(DEV_SCENARIOS);
  protected readonly titleOf = playTestTitle;
  private readonly last = inject(LastPlayTests);
  /** The mission that the dialog is open for. */
  protected readonly choosing = signal<{ scenario: Scenario; first: PlayTestState } | undefined>(
    undefined,
  );
  private readonly back = viewChild.required<ElementRef<HTMLButtonElement>>('back');

  constructor() {
    // The button that opened the list is gone, and this one starts nothing.
    afterNextRender(() => this.back().nativeElement.focus());
  }

  protected pick(scenario: Scenario): void {
    const first = this.last.stateOf(scenario);
    if (first) this.choosing.set({ scenario, first });
    else this.picked.emit({ scenario, bonuses: undefined });
  }

  protected start(scenario: Scenario, state: PlayTestState): void {
    const progress = progressWith(scenario, state);
    if (!progress) return;
    this.last.keep(scenario, state);
    this.choosing.set(undefined);
    this.picked.emit({ scenario, bonuses: bonusesOf(progress) });
  }

  protected missionTitle(scenario: Scenario): string {
    const story = storyMissionNamed(scenario.story);
    if (!story) return this.texts.text('start.practice');
    const mission = this.texts.text(`${story}.name`);
    return scenario.harder ? this.texts.text('start.harder', { mission }) : mission;
  }
}
