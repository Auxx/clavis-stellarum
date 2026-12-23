import { Injectable, signal } from '@angular/core';
import { startingRanges, type WeaponRanges } from '../../game/combat/weapons';

/** The speeds the mission can run at, where 1 is real time (AC-APP-006.8). */
export const DEBUG_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
export type DebugSpeed = (typeof DEBUG_SPEEDS)[number];

/**
 * What is set in the debug panel. It lives as long as the page, so that a restarted mission
 * shows the panel as it was, and is never stored in the browser (D-31.4).
 */
@Injectable({ providedIn: 'root' })
export class DebugSettings {
  /** Which sections of the panel are open. */
  readonly sections = {
    performance: signal(true),
    resources: signal(false),
    view: signal(false),
    raids: signal(false),
    weaponRanges: signal(false),
    speed: signal(false),
  };
  /** How fast the mission runs (AC-APP-006.8). */
  readonly speed = signal<DebugSpeed>(1);
  /** Whether what is selected shows how far it sees and reaches (AC-APP-006.3). */
  readonly showRanges = signal(false);
  /** Whether everything on the map is drawn, without fog (AC-APP-006.4). */
  readonly hideFog = signal(false);
  /**
   * How far each weapon reaches (AC-APP-006.7). Replaced to change it, never changed in place,
   * so that whoever keeps the object can tell whether it is still the latest.
   */
  readonly weaponRanges = signal<WeaponRanges>(startingRanges());
}
