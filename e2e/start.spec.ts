import { expect, test } from '@playwright/test';
import { boxOf, setSafeAreaInsets } from './helpers';

test('shows the game name and the choices (AC-APP-002.1, AC-SAV-002.1)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Clavis Stellarum' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New campaign' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Practice battle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
});

test('loads nothing from other sites (AC-APP-001.2)', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL ?? '') && !request.url().startsWith('data:')) {
      foreign.push(request.url());
    }
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(foreign).toEqual([]);
});

test('starting the mission makes no network requests (AC-APP-001.2)', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByRole('button', { name: 'Practice battle' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(500);
  expect(requests).toEqual([]);
});

test('the buttons are fully visible and at least 44 x 44 on a small screen, in portrait and landscape (AC-APP-003.2, 003.4)', async ({
  page,
}) => {
  for (const size of [
    { width: 360, height: 640 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Practice battle' })).toBeVisible();
    for (const button of await page.getByRole('button').all()) {
      const box = await boxOf(button);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    }
  }
});

test('the viewport allows drawing under the notch (AC-APP-003.4)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
});

test('the buttons stay clear of the notch (AC-APP-003.4)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  // Insets this large leave only the lower right corner free.
  await setSafeAreaInsets(page, { top: 400, right: 0, bottom: 0, left: 120 });
  await expect
    .poll(async () => {
      const box = await boxOf(page.getByRole('button', { name: 'Practice battle' }));
      return box.x >= 120 && box.y >= 400 && box.x + box.width <= 360 && box.y + box.height <= 640;
    })
    .toBe(true);
});

test('Full screen switches the browser to full screen and back, also into a mission (AC-APP-002.3)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Others have no full screen without a window');
  await page.goto('/');
  const isFull = () => page.evaluate(() => document.fullscreenElement !== null);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect.poll(isFull).toBe(true);
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect.poll(isFull).toBe(false);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.getByRole('button', { name: 'Practice battle' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await isFull()).toBe(true);
});
