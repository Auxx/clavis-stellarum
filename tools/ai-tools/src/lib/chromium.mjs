import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

/**
 * The Chromium to start when the one that belongs to this version of Playwright isn't installed, as
 * in a cloud session, which has another one. Undefined where Playwright finds its own, or finds none.
 * The end-to-end tests use it too, in `playwright.config.ts`.
 * @param {string} own
 * @param {string | undefined} folder
 * @returns {string | undefined}
 */
export function otherChromium(
  own = chromium.executablePath(),
  folder = process.env['PLAYWRIGHT_BROWSERS_PATH'],
) {
  if (!folder || existsSync(own)) return undefined;
  const other = join(folder, 'chromium');
  return existsSync(other) ? other : undefined;
}
