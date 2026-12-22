import { expect, test } from '@playwright/test';
import { boxOf, setSafeAreaInsets } from './helpers';

test('shows the game name and a start button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Clavis Stellarum' })).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(1);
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
  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(500);
  expect(requests).toEqual([]);
});

test('the start button is fully visible and at least 44 x 44 on a small screen, in portrait and landscape (AC-APP-003.2, 003.4)', async ({
  page,
}) => {
  for (const size of [
    { width: 360, height: 640 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/');
    const button = page.getByRole('button');
    await expect(button).toBeVisible();
    const box = await boxOf(button);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
});

test('the viewport allows drawing under the notch (AC-APP-003.4)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
});

test('the start button stays clear of the notch (AC-APP-003.4)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  // Insets this large leave only the lower right corner free.
  await setSafeAreaInsets(page, { top: 400, right: 0, bottom: 0, left: 120 });
  await expect
    .poll(async () => {
      const box = await boxOf(page.getByRole('button'));
      return box.x >= 120 && box.y >= 400 && box.x + box.width <= 360 && box.y + box.height <= 640;
    })
    .toBe(true);
});
