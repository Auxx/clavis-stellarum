import { type BrowserContext, expect, type Page, test as base } from '@playwright/test';
import { AFTER_MISSION_1, readQuestion, storedSave } from './helpers';
import { writeSave } from '../src/app/campaign/save';
import { Site } from './site';

/**
 * The built game with its service worker (REQ-OFF-001, REQ-OFF-002), each test on a site of its own.
 * Only in Chromium, and not on the development server, which has no service worker.
 */
const test = base.extend<{ site: Site }>({
  // Playwright wants the braces.
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, use) => {
    const site = await Site.open();
    await use(site);
    await site.remove();
  },
});

/** Waits until the game is kept, so that it opens without a connection. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

const stores = (page: Page) => page.evaluate(() => caches.keys());

/** Collects what goes wrong in the pages. */
function troubles(context: BrowserContext): string[] {
  const found: string[] = [];
  context.on('requestfailed', (request) => found.push(`failed: ${request.url()}`));
  context.on('console', (message) => {
    if (message.type() === 'error') found.push(`error: ${message.text()}`);
  });
  context.on('weberror', (error) => found.push(`error: ${error.error().message}`));
  return found;
}

/** Opens the game when it is kept already, and releases another version, which waits. */
async function openWithUpdate(page: Page, site: Site) {
  await page.goto(site.url);
  await kept(page);
  site.release('second');
  await page.reload();
  await expect(page.getByTestId('update')).toBeVisible();
}

test('plays without a connection, with and without ?test (AC-OFF-001.1, 001.3)', async ({
  page,
  context,
  site,
}) => {
  await page.goto(site.url);
  await kept(page);
  await site.disconnect();
  const found = troubles(context);
  await page.reload();
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await expect(page.getByTestId('update')).toHaveCount(0);
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('version')).toBeVisible();

  await page.goto(`${site.url}/?test`);
  await page.getByTestId('practice-battle').click();
  await page.getByTestId('play-test-mission').click();
  await expect(page.locator('canvas')).toBeVisible();
  // The sounds and fonts too.
  await page.waitForLoadState('networkidle');
  expect(found).toEqual([]);
});

test('can be used before everything is kept (AC-OFF-001.2)', async ({ page, site }) => {
  site.hold(/\.woff$/);
  await page.goto(site.url);
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await navigator.serviceWorker.getRegistration())?.installing?.state,
      ),
    )
    .toBe('installing');
  await page.getByTestId('new-campaign').click();
  await expect(page.getByTestId('conversation-next')).toBeVisible();
  site.letGo();
  await kept(page);
});

test('"Update" starts the new version, and the old files go (AC-OFF-002.1, 002.2)', async ({
  page,
  site,
}) => {
  await openWithUpdate(page, site);
  await expect(page).toHaveTitle('Clavis Stellarum');
  await storedSave(page, { data: writeSave(AFTER_MISSION_1) });
  // Starting the old version again leaves the files of the one that waits.
  await page.reload();
  await expect(page.getByTestId('update')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await stores(page)).toHaveLength(2);
  await page.getByTestId('update').click();
  await expect(page).toHaveTitle('second');
  // The save is still there (AC-OFF-002.3).
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await expect(page.getByTestId('update')).toHaveCount(0);
  await expect.poll(() => stores(page)).toHaveLength(1);
  await site.disconnect();
  await page.reload();
  await expect(page).toHaveTitle('second');
  await expect(page.getByTestId('new-campaign')).toBeVisible();
});

test('without "Update", the new version comes the next time the game opens (AC-OFF-002.2)', async ({
  page,
  context,
  site,
}) => {
  await openWithUpdate(page, site);
  await page.close();
  await expect(async () => {
    const next = await context.newPage();
    try {
      await next.goto(site.url);
      await expect(next).toHaveTitle('second', { timeout: 500 });
      await expect(next.getByTestId('new-campaign')).toBeVisible();
    } finally {
      await next.close();
    }
  }).toPass();
});

test('another tab goes on with its own version, in a mission too (AC-OFF-002.2, 002.3)', async ({
  page,
  context,
  site,
}) => {
  await openWithUpdate(page, site);
  const other = await context.newPage();
  await other.goto(`${site.url}/?test`);
  await other.getByTestId('practice-battle').click();
  await other.getByTestId('play-test-mission').click();
  await expect(other.locator('canvas')).toBeVisible();
  const main = await other.evaluate(
    () => document.querySelector<HTMLScriptElement>('script[src^="main-"]')?.src ?? '',
  );

  await page.getByTestId('update').click();
  await expect(page).toHaveTitle('second');
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await expect(other).toHaveTitle('Clavis Stellarum');
  await expect(other.locator('canvas')).toBeVisible();
  // Its files are gone from the site, but not for this tab.
  const status = other.evaluate(
    async (url) => (await fetch(url, { cache: 'no-store' })).status,
    main,
  );
  expect((await context.request.get(main)).status()).toBe(404);
  expect(await status).toBe(200);

  // Back on its start screen, it can start the new version as well.
  await other.getByTestId('pause-toggle').click();
  await other.getByTestId('pause-leave').click();
  await readQuestion(other);
  await other.getByTestId('pause-confirm').click();
  await other.getByTestId('update').click();
  await expect(other).toHaveTitle('second');
});

test('plays on in a browser that refuses to keep it (AC-OFF-001.4)', async ({ page, site }) => {
  await page.addInitScript(() => {
    navigator.serviceWorker.register = () =>
      Promise.reject(new DOMException('no', 'SecurityError'));
  });
  await page.goto(`${site.url}/?test`);
  await page.getByTestId('practice-battle').click();
  await page.getByTestId('play-test-mission').click();
  await expect(page.locator('canvas')).toBeVisible();
});

test('Chromium finds nothing wrong with the manifest (AC-OFF-003.1)', async ({ page, site }) => {
  await page.goto(site.url);
  await kept(page);
  const browser = await page.context().newCDPSession(page);
  const { url, errors, data } = await browser.send('Page.getAppManifest');
  expect(url).toBe(`${site.url}/manifest.webmanifest`);
  expect(errors).toEqual([]);
  const manifest = JSON.parse(data ?? '') as Record<string, unknown>;
  expect(manifest).toMatchObject({ name: 'Clavis Stellarum', display: 'standalone' });
  // In any orientation.
  expect(manifest).not.toHaveProperty('orientation');
  // It fetches the icons as well. Each test has a private window, where nothing can be installed.
  const { installabilityErrors } = await browser.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito')).toEqual([]);

  const icons = manifest['icons'] as { src: string; sizes: string }[];
  const sizes = await page.evaluate(
    (sources) =>
      Promise.all(
        sources.map(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return `${image.naturalWidth}x${image.naturalHeight}`;
        }),
      ),
    icons.map(({ src }) => src),
  );
  expect(sizes).toEqual(icons.map((icon) => icon.sizes));
});
