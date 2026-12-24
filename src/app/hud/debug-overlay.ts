import {
  AccordionContent,
  AccordionGroup,
  AccordionPanel,
  AccordionTrigger,
} from '@angular/aria/accordion';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  InjectionToken,
  input,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import type { DebugCommand } from '../../game/debug/debug-commands';
import type { Resources } from '../../game/economy/resources';
import type { Faction } from '../../game/faction';
import type { WeaponType } from '../../game/values';
import type { FrameStats, FrameStatsReading } from '../render/frame-stats';
import { DEBUG_SPEEDS, DebugSettings } from './debug-settings';
import { type RaidReading, RaidTimers } from './raid-timers';
import { WeaponRangesPanel } from './weapon-ranges';

/** Whether the address has `?debug`, with or without a value. It also works on a phone. */
export const DEBUG_MODE = new InjectionToken<boolean>('DEBUG_MODE', {
  providedIn: 'root',
  factory: () => new URLSearchParams(window.location.search).has('debug'),
});

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/** How much a button adds (AC-APP-006.2). */
const ADDED = 1000;

/**
 * The debug panel: the hidden performance readout (AC-APP-004.3) and the tools for play testing
 * (REQ-APP-006), in sections that open and close. Each number is alone in an element with its
 * own `data-testid`, so that tests can read it, also while its section is closed.
 */
@Component({
  selector: 'app-debug-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AccordionContent,
    AccordionGroup,
    AccordionPanel,
    AccordionTrigger,
    RaidTimers,
    WeaponRangesPanel,
  ],
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <div class="panel" ngAccordionGroup>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-performance"
          [panel]="performancePanel"
          [(expanded)]="sections.performance"
        >
          Performance
        </button>
      </h2>
      <div ngAccordionPanel #performancePanel="ngAccordionPanel" [preserveContent]="true">
        <ng-template ngAccordionContent>
          @if (reading(); as now) {
            <dl>
              <dt>Frame rate</dt>
              <dd>
                <span data-testid="debug-fps">{{ now.fps.toFixed(1) }}</span> fps
              </dd>
              <dt>Tick average</dt>
              <dd>
                <span data-testid="debug-tick-average">{{ now.tickAverageMs.toFixed(2) }}</span> ms
              </dd>
              <dt>Tick worst</dt>
              <dd>
                <span data-testid="debug-tick-worst">{{ now.tickWorstMs.toFixed(2) }}</span> ms
              </dd>
              <dt>Time behind</dt>
              <dd>
                <span data-testid="debug-behind">{{ now.behindMs.toFixed(0) }}</span> ms
              </dd>
              <dt>Time dropped</dt>
              <dd>
                <span data-testid="debug-dropped">{{ now.droppedMs.toFixed(0) }}</span> ms
              </dd>
              <dt>Units</dt>
              <dd>
                <span data-testid="debug-units">{{ now.units }}</span>
              </dd>
              <dt>Start</dt>
              <dd>
                <span data-testid="debug-start">{{ now.startMs?.toFixed(0) ?? '-' }}</span> ms
              </dd>
            </dl>
          }
        </ng-template>
      </div>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-resources"
          [panel]="resourcesPanel"
          [(expanded)]="sections.resources"
        >
          Resources
        </button>
      </h2>
      <div ngAccordionPanel #resourcesPanel="ngAccordionPanel">
        <ng-template ngAccordionContent>
          <div class="tools">
            <button type="button" data-testid="debug-add-substrate" (click)="add('substrate')">
              Add 1,000 substrate
            </button>
            <button type="button" data-testid="debug-add-water" (click)="add('water')">
              Add 1,000 water
            </button>
          </div>
        </ng-template>
      </div>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-view"
          [panel]="viewPanel"
          [(expanded)]="sections.view"
        >
          View
        </button>
      </h2>
      <div ngAccordionPanel #viewPanel="ngAccordionPanel">
        <ng-template ngAccordionContent>
          <div class="tools">
            <button
              type="button"
              data-testid="debug-show-ranges"
              [attr.aria-pressed]="showRanges()"
              (click)="showRanges.set(!showRanges())"
            >
              Show ranges
            </button>
            <button
              type="button"
              data-testid="debug-hide-fog"
              [attr.aria-pressed]="hideFog()"
              (click)="hideFog.set(!hideFog())"
            >
              Hide fog
            </button>
          </div>
        </ng-template>
      </div>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-speed"
          [panel]="speedPanel"
          [(expanded)]="sections.speed"
        >
          <!-- Also while closed, so that another speed isn't forgotten. -->
          {{ speed() === 1 ? 'Speed' : 'Speed ' + speed() + '×' }}
        </button>
      </h2>
      <div ngAccordionPanel #speedPanel="ngAccordionPanel">
        <ng-template ngAccordionContent>
          <div class="tools speeds" role="group" aria-label="Mission speed">
            @for (option of speeds; track option) {
              <button
                type="button"
                [attr.data-testid]="'debug-speed-' + option"
                [attr.aria-pressed]="speed() === option"
                (click)="speed.set(option)"
              >
                {{ option }}×
              </button>
            }
          </div>
        </ng-template>
      </div>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-weapon-ranges"
          [panel]="weaponRangesPanel"
          [(expanded)]="sections.weaponRanges"
        >
          Weapon ranges
        </button>
      </h2>
      <div ngAccordionPanel #weaponRangesPanel="ngAccordionPanel">
        <ng-template ngAccordionContent>
          <app-weapon-ranges [read]="readWeapons()" />
        </ng-template>
      </div>
      <h2>
        <button
          type="button"
          ngAccordionTrigger
          data-testid="debug-section-raids"
          [panel]="raidsPanel"
          [(expanded)]="sections.raids"
        >
          Raids
        </button>
      </h2>
      <div ngAccordionPanel #raidsPanel="ngAccordionPanel">
        <!-- Gone while the section is closed, so that nothing reads the raids then. -->
        <ng-template ngAccordionContent>
          <app-raid-timers [read]="readRaids()" (sendNow)="sendRaid($event)" />
        </ng-template>
      </div>
    </div>
  `,
  styles: `
    /* On the right, where the mission screen gives it the height that is left above the alerts.
       Over the dialog of a pause, so that all of it can be used while paused. */
    :host {
      position: relative;
      z-index: var(--layer-debug);
      display: flex;
      min-height: 0;
      padding: 0 0.25rem 0.25rem;
    }

    /* Light on dark, to stay readable over any terrain. Takes the pointer and scrolls like the
       panel in the other corner (panel.css). */
    .panel {
      box-sizing: border-box;
      width: 13rem;
      overflow-y: auto;
      border-radius: 4px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font-size: 0.75rem;
      pointer-events: auto;
      touch-action: pan-y;
      overscroll-behavior: contain;
    }

    h2 {
      margin: 0;
      font-size: 0.875rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      width: 100%;
      min-height: 44px;
      padding: 0.25rem 0.5rem;
      color: var(--ui-text);
      font: inherit;
      text-align: left;
    }

    h2 button {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      border: 0;
      background: none;
    }

    /* Inside the panel, which would cut off an outline around the button. */
    button:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -3px;
    }

    h2 button::before {
      content: '▸' / '';
    }

    h2 button[aria-expanded='true']::before {
      content: '▾' / '';
    }

    /* A closed section, whose content may still be there. */
    [inert] {
      display: none;
    }

    .tools {
      display: grid;
      gap: 0.25rem;
      padding: 0 0.5rem 0.5rem;
    }

    .tools button {
      border: 1px solid rgb(var(--ui-light) / 60%);
      border-radius: 4px;
      background: var(--ui-panel);
      font-size: 0.875rem;
      line-height: 1.35;
    }

    /* As many side by side as fit, each at least 44 pixels wide (AC-APP-003.4). */
    .speeds {
      grid-template-columns: repeat(auto-fill, minmax(3.25rem, 1fr));
    }

    .speeds button {
      padding-inline: 0.25rem;
      text-align: center;
    }

    /* A toggle that is on. */
    .tools button[aria-pressed='true'] {
      background: var(--ui-text);
      color: var(--ui-dark);
    }

    /* White around a white button would not show. */
    .tools button[aria-pressed='true']:focus-visible {
      outline-color: var(--ui-dark);
    }

    dl {
      display: grid;
      grid-template-columns: 1fr auto;
      column-gap: 0.75rem;
      margin: 0;
      padding: 0 0.5rem 0.5rem;
      font-variant-numeric: tabular-nums;
    }

    dd {
      margin: 0;
      text-align: right;
    }

    /* Narrow, to fit beside the panel on the left of the smallest phone. */
    @media (max-width: 30rem) {
      .panel {
        width: 9.25rem;
      }

      dl {
        column-gap: 0.375rem;
        font-size: 0.6875rem;
      }
    }
  `,
})
export class DebugOverlay implements OnInit {
  readonly stats = input.required<FrameStats>();
  /** Whom the tools help. */
  readonly player = input.required<Faction>();
  /** Reads the raids of the mission, or undefined before it has started. */
  readonly readRaids = input.required<() => RaidReading | undefined>();
  /** Reads the kinds of weapon among what is selected. */
  readonly readWeapons = input.required<() => readonly WeaponType[]>();
  /** A tool that changes the mission was used. */
  readonly send = output<DebugCommand>();
  private readonly settings = inject(DebugSettings);
  protected readonly sections = this.settings.sections;
  protected readonly showRanges = this.settings.showRanges;
  protected readonly hideFog = this.settings.hideFog;
  protected readonly speed = this.settings.speed;
  protected readonly speeds = DEBUG_SPEEDS;
  protected readonly reading = signal<FrameStatsReading | undefined>(undefined);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const update = () => this.reading.set(this.stats().read(performance.now()));
    update();
    const timer = setInterval(update, UPDATE_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected sendRaid(number: number): void {
    this.send.emit({ type: 'debugSendRaid', number });
  }

  protected add(resource: keyof Resources): void {
    const added: Resources = { substrate: 0, water: 0, [resource]: ADDED };
    this.send.emit({ type: 'debugAddResources', faction: this.player(), ...added });
  }
}
