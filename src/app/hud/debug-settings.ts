import { Injectable, signal } from '@angular/core';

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
  };
  /** Whether what is selected shows how far it sees and reaches (AC-APP-006.3). */
  readonly showRanges = signal(false);
  /** Whether everything on the map is drawn, without fog (AC-APP-006.4). */
  readonly hideFog = signal(false);
}
