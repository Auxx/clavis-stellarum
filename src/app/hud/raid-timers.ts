import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { TICK_RATE } from '../../game/clock';
import type { NextRaid, RaidForecast, RaidOnTheWay } from '../../game/enemy/raids';
import type { RaidTarget } from '../../game/scenarios/scenario';
import type { BuildingType, RaidForce, UnitType } from '../../game/values';
import { NAMES } from './alerts';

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
 * (AC-APP-006.5). It reads them as long as it exists.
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
            <li>{{ describe(raid) }}</li>
          }
        </ul>
      }
      @if (now.onTheWay.length > 0) {
        <ul aria-label="Raids on their way">
          @for (raid of now.onTheWay; track raid.number) {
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

    ul[aria-label='Raids on their way'] {
      border-top: 1px solid rgb(255 255 255 / 60%);
    }
  `,
})
export class RaidTimers implements OnInit {
  /** Reads the raids, or gives undefined before the mission has started. */
  readonly read = input.required<() => RaidReading | undefined>();
  protected readonly reading = signal<RaidReading | undefined>(undefined);
  /** The line that says what the timer waits for, while it stands still. */
  protected readonly waiting = computed(() => {
    const targets = this.reading()?.next.waitingFor;
    return targets && `Waiting for ${targets.map(targetName).join(' or ')}`;
  });
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const update = () => this.reading.set(this.read()());
    update();
    const timer = setInterval(update, UPDATE_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected describe({ number, route, units, ticks }: NextRaid): string {
    const force = (Object.keys(units) as (keyof RaidForce)[])
      .filter((type) => units[type] > 0)
      .map((type) => counted(units[type], type));
    return `Raid ${number}, route ${route}: ${force.join(', ')}, in ${countdown(ticks)}`;
  }

  protected progress({ number, route, left, waiting }: RaidOnTheWay): string {
    const units = `${left} ${left === 1 ? 'unit' : 'units'} left`;
    const inside = waiting > 0 ? `, ${waiting} of them waiting for a free exit` : '';
    return `Raid ${number}, route ${route}: ${units}${inside}`;
  }
}

/** A name from `NAMES` as it is written inside a sentence. */
function nameOf(type: UnitType | BuildingType): string {
  return NAMES[type].toLowerCase();
}

/** "Infantry" is the same for one and for many, and takes no article. */
function isMass(type: UnitType | BuildingType): boolean {
  return nameOf(type).endsWith('infantry');
}

function counted(count: number, type: UnitType): string {
  return `${count} ${nameOf(type)}${count === 1 || isMass(type) ? '' : 's'}`;
}

function targetName(target: RaidTarget): string {
  const type = 'unit' in target ? target.unit : target.building;
  if (type === 'any') return 'unit' in target ? 'a unit' : 'a building';
  return isMass(type) ? nameOf(type) : `a ${nameOf(type)}`;
}

/** Mission time as minutes and seconds. A second that has started counts as a whole one. */
function countdown(ticks: number): string {
  const seconds = Math.ceil(ticks / TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
