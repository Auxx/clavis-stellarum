import type { Type } from '@angular/core';

/**
 * Takes the place of `dev-save.ts` in the production build (`angular.json`), so that nothing
 * of the development page is shipped.
 */
export function devSavePageFor(search: string): Type<unknown> | undefined {
  void search;
  return undefined;
}
