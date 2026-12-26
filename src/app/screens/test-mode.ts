import { InjectionToken } from '@angular/core';

/**
 * Whether the start screen leads to the play tests, which `?test` asks for (AC-APP-008.1). Apart
 * from their list, which is not in the first download.
 */
export const TEST_MODE = new InjectionToken<boolean>('TEST_MODE', {
  providedIn: 'root',
  factory: () => new URLSearchParams(window.location.search).has('test'),
});
