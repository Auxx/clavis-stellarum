import { expect, test } from '@playwright/test';
import { boxOf } from './helpers';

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
