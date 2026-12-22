import { expect, test } from '@playwright/test';

test('shows the game name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Clavis Stellarum' })).toBeVisible();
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
