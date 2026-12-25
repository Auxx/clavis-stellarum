import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import type { NextRaid, RaidForecast, RaidOnTheWay } from '../../game/enemy/raids';
import type { RaidTarget } from '../../game/scenarios/scenario';
import type { BuildingType, RaidForce, UnitType } from '../../game/values';
import { countdown } from './countdown';
import { Texts } from '../i18n/texts';
import { nameInSentenceKey } from './names';

/** What the list shows of the mission's raids. */
export interface RaidReading {
  next: RaidForecast;
  onTheWay: RaidOnTheWay[];
}

/** Four times a second, not every frame (A-1.11). */
const UPDATE_MS = 250;

/**
 * The raids of the mission for the debug panel: the next ones with their countdowns, and
 * below them those on their way, so that the first don't move when one is added
 * (AC-APP-006.5). A button beside each of the next ones asks to send it at once
 * (AC-APP-006.6). It reads them as long as it exists.
 */
@Component({
  selector: 'app-raid-timers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (reading(); as now) {
      @if (waiting(); as line) {
        <p>{{ line }}</p>
      }
      @if (now.next.raids.length > 0) {
        <ul aria-label="Next raids">
          @for (raid of now.next.raids; track raid.number) {
            <li>
              <span>{{ describe(raid) }}</span>
              <button
                type="button"
                [attr.aria-label]="'Send now, raid ' + raid.number"
                [disabled]="now.next.waitingFor !== null"
                (click)="sendNow.emit(raid.number)"
              >
                Send now
              </button>
            </li>
          }
        </ul>
      }
      @if (now.onTheWay.length > 0) {
        <ul aria-label="Raids on their way">
          @for (raid of now.onTheWay; track raid.key) {
            <li>{{ progress(raid) }}</li>
          }
        </ul>
      }
      @if (now.next.raids.length === 0 && now.onTheWay.length === 0) {
        <p>No raids in this mission</p>
      }
    }
  `,
  styles: `
    /* The panel is narrow on a phone, so everything wraps. */
    :host {
      display: block;
      padding: 0 0.5rem 0.5rem;
      overflow-wrap: anywhere;
      font-variant-numeric: tabular-nums;
    }

    p,
    ul {
      margin: 0;
      padding: 0;
    }

    ul {
      list-style: none;
    }

    li,
    p {
      padding: 0.125rem 0;
    }

    ul[aria-label='Next raids'] li {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    li span {
      flex: 1;
      min-width: 0;
    }

    /* Like the other buttons of the debug panel, at least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0.25rem;
      border: 1px solid rgb(var(--ui-light) / 60%);
      border-radius: 4px;
      background: var(--ui-panel);
      color: var(--ui-text);
      font: inherit;
      line-height: 1.35;
    }

    button:disabled {
      opacity: 0.5;
    }

    /* Inside the panel, which would cut off an outline around the button. */
    button:focus-visible {
      outline: 2px solid var(--ui-text);
      outline-offset: -3px;
    }

    /* In the narrow panel of a phone, "Send now" breaks in two, to leave the text room. */
    @media (max-width: 30rem) {
      button {
        width: 44px;
      }
    }

    ul[aria-label='Raids on their way'] {
      border-top: 1px solid rgb(var(--ui-light) / 60%);
    }
  `,
})
export class RaidTimers implements OnInit {
  /** Reads the raids, or gives undefined before the mission has started. */
  readonly read = input.required<() => RaidReading | undefined>();
  /** The button of a raid was pressed, with the number of the raid. */
  readonly sendNow = output<number>();
  protected readonly reading = signal<RaidReading | undefined>(undefined);
  /** The line that says what the timer waits for, while it stands still. */
  protected readonly waiting = computed(() => {
    const targets = this.reading()?.next.waitingFor;
    return (
      targets &&
      `Waiting for ${targets.map((target) => targetName(target, this.nameOf)).join(' or ')}`
    );
  });
  private readonly destroyRef = inject(DestroyRef);
  private readonly texts = inject(Texts);

  ngOnInit(): void {
    const update = () => this.reading.set(this.read()());
    update();
    const timer = setInterval(update, UPDATE_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected describe({ number, route, units, ticks }: NextRaid): string {
    const force = (Object.keys(units) as (keyof RaidForce)[])
      .map((type) => ({ type, count: units[type] ?? 0 }))
      .filter(({ count }) => count > 0)
      .map(({ type, count }) => counted(count, this.nameOf(type)));
    return `Raid ${number}, route ${route}: ${force.join(', ')}, in ${countdown(ticks)}`;
  }

  protected progress({ number, route, byHand, left, waiting }: RaidOnTheWay): string {
    const hand = byHand ? ', sent by hand' : '';
    const units = `${left} ${left === 1 ? 'unit' : 'units'} left`;
    const inside = waiting > 0 ? `, ${waiting} of them waiting for a free exit` : '';
    return `Raid ${number}, route ${route}${hand}: ${units}${inside}`;
  }

  /** A unit's or building's name as it is written inside a sentence. */
  private readonly nameOf = (type: UnitType | BuildingType): string =>
    this.texts.text(nameInSentenceKey(type));
}

/** "Infantry" is the same for one and for many, and takes no article. */
function isMass(name: string): boolean {
  return name.endsWith('infantry');
}

function counted(count: number, name: string): string {
  return `${count} ${name}${count === 1 || isMass(name) ? '' : 's'}`;
}

function targetName(target: RaidTarget, nameOf: (type: UnitType | BuildingType) => string): string {
  const type = 'unit' in target ? target.unit : target.building;
  if (type === 'any') return 'unit' in target ? 'a unit' : 'a building';
  const name = nameOf(type);
  return isMass(name) ? name : `a ${name}`;
}
