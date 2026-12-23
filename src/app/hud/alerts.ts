import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import type { MissionEvent } from '../../game/events';
import type { Faction } from '../../game/faction';
import type { BuildingType, UnitType } from '../../game/values';
import type { Point } from '../render/camera';

/** One alert that is being shown. The position is in tiles. */
export interface Alert {
  /** Tells alerts apart, also two about the same unit. */
  key: number;
  about: 'underAttack' | 'noFieldLeft';
  /** What it is about. No unit and building have the same name. */
  type: UnitType | BuildingType;
  x: number;
  y: number;
}

/** How long an alert stays. */
const ALERT_MS = 5000;
/** The most shown at once, so that they never fill a phone's screen. */
const MOST = 3;

/**
 * The player's alerts (AC-UNT-006.3, AC-BLD-004.4, AC-ECO-002.4). They belong to the interface and not to the
 * mission, so they run on real time. The signal changes only when the list does, not
 * every frame (A-1.11).
 */
export class AlertLog {
  private readonly shown = signal<readonly Alert[]>([]);
  readonly current = this.shown.asReadonly();
  /** How long each alert has been shown. One added since the last frame has no time yet. */
  private readonly ages = new Map<Alert, number | undefined>();
  private lastKey = 0;

  constructor(private readonly player: Faction) {}

  /** Call after every tick, because the mission only holds the events of the last one. */
  record(events: readonly MissionEvent[]): void {
    for (const event of events) {
      const about = event.type;
      if (about !== 'underAttack' && about !== 'noFieldLeft') continue;
      if (event.faction !== this.player) continue;
      // Harvesters that work together run out together, and one alert says it for all.
      if (about === 'noFieldLeft' && this.isShowing(about)) continue;
      const { x, y } = event;
      this.ages.set({ key: ++this.lastKey, about, type: subjectOf(event), x, y }, undefined);
      // A map keeps the order things were added in, so the first is the oldest.
      if (this.ages.size > MOST) this.ages.delete(this.ages.keys().next().value as Alert);
      this.publish();
    }
  }

  /** Call once per frame, with the time since the frame before. */
  update(elapsedMs: number): void {
    let expired = false;
    for (const [alert, age] of this.ages) {
      const next = age === undefined ? 0 : age + elapsedMs;
      if (next < ALERT_MS) this.ages.set(alert, next);
      else expired = this.ages.delete(alert);
    }
    if (expired) this.publish();
  }

  private isShowing(about: Alert['about']): boolean {
    return [...this.ages.keys()].some((alert) => alert.about === about);
  }

  private publish(): void {
    this.shown.set([...this.ages.keys()]);
  }
}

/** What an event that raises an alert is about. */
function subjectOf(
  event: Extract<MissionEvent, { type: Alert['about'] }>,
): UnitType | BuildingType {
  if (event.type === 'noFieldLeft') return 'harvester';
  return event.kind === 'unit' ? event.unitType : event.buildingType;
}

/** What units and buildings are called in the interface. */
export const NAMES: Record<UnitType | BuildingType, string> = {
  rifleInfantry: 'Rifle infantry',
  rocketInfantry: 'Rocket infantry',
  mainTank: 'Main tank',
  harvester: 'Harvester',
  mobileCamp: 'Mobile camp',
  campCentre: 'Camp centre',
  fuelPlant: 'Fuel plant',
  substrateRefinery: 'Substrate refinery',
  waterPump: 'Water pump',
  barracks: 'Barracks',
  vehicleFactory: 'Vehicle factory',
  gunTurret: 'Gun turret',
};

/**
 * Shows the alerts, each as a button that asks for the camera to go there. It only shows
 * what it is given and says what was pressed.
 */
@Component({
  selector: 'app-alerts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The right button gives orders on the map, so it opens no menu over it either.
  host: { '(contextmenu)': '$event.preventDefault()' },
  template: `
    <!-- Always there, because a screen reader only announces what is added to it. -->
    <div role="log" aria-live="polite" aria-label="Alerts">
      @for (alert of alerts(); track alert.key) {
        <button type="button" data-testid="alert" (click)="show.emit({ x: alert.x, y: alert.y })">
          <span>
            @if (alert.about === 'noFieldLeft') {
              No known substrate left to gather
            } @else {
              {{ names[alert.type] }} under attack
            }</span
          >&ngsp;
          <span class="action">Show</span>
        </button>
      }
    </div>
  `,
  styles: `
    /* Above the action bar, on the same side as the debug overlay, which is at the top.
       Placed by hand because an absolute box ignores the interface layer's padding. */
    :host {
      position: absolute;
      right: var(--safe-right);
      /* The action bar is a 44 pixel button with 0.5rem around it. */
      bottom: calc(var(--safe-bottom) + 44px + 1rem);
      padding: 0 0.5rem;
    }

    /* Too narrow for the deploy buttons beside it, so it goes above their row. */
    @media (max-width: 30rem) {
      :host {
        bottom: calc(var(--safe-bottom) + 88px + 2rem);
      }
    }

    div {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.5rem;
    }

    /* At least 44 × 44 CSS pixels (AC-APP-003.4). */
    button {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.75rem;
      border: 1px solid #ff6a4d;
      border-radius: 4px;
      background: rgb(0 0 0 / 75%);
      color: #fff;
      font: inherit;
      font-size: 0.875rem;
    }

    .action {
      text-decoration: underline;
    }
  `,
})
export class Alerts {
  readonly alerts = input.required<readonly Alert[]>();
  /** The place to move the camera to, in tiles. */
  readonly show = output<Point>();
  protected readonly names = NAMES;
}
