import { expect, test } from '@playwright/test';
import { boxOf, openPlayTests, PHONE_SIZES, setSafeAreaInsets } from './helpers';

test('shows the game name and the choices (AC-APP-002.1, AC-SAV-002.1)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Clavis Stellarum' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New campaign' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Practice battle' })).toHaveCount(0);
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
  await openPlayTests(page);
  await page.waitForLoadState('networkidle');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByTestId('play-test-mission').click();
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
    await page.goto('/?test');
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
  await page.goto('/?test');
  // Insets this large leave only the lower right corner free.
  await setSafeAreaInsets(page, { top: 400, right: 0, bottom: 0, left: 120 });
  await expect
    .poll(async () => {
      const box = await boxOf(page.getByRole('button', { name: 'Practice battle' }));
      return box.x >= 120 && box.y >= 400 && box.x + box.width <= 360 && box.y + box.height <= 640;
    })
    .toBe(true);
});

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`every play test and the way back can be pressed at ${size.width} × ${size.height} (AC-APP-008.4)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openPlayTests(page);
    const back = page.getByTestId('play-back');
    await expect(back).toBeFocused();
    const list = await boxOf(page.locator('app-play-test-list .lists'));
    const { y: backY, height: backHeight } = await boxOf(back);
    expect(backY).toBeGreaterThanOrEqual(list.y + list.height);
    expect(backY + backHeight).toBeLessThanOrEqual(size.height);
    const entries = await page.locator('app-play-test-list .lists button').all();
    expect(entries.length).toBeGreaterThan(20);
    for (const entry of entries) {
      await entry.scrollIntoViewIfNeeded();
      const box = await boxOf(entry);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y).toBeGreaterThanOrEqual(list.y);
      expect(box.y + box.height).toBeLessThanOrEqual(list.y + list.height);
    }
    await back.click();
    await expect(page.getByTestId('new-campaign')).toBeVisible();
    await expect(page.locator('app-play-test-list')).toHaveCount(0);
  });
}

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`Run on the bank has all of its cards in reach at ${size.width} × ${size.height} (AC-APP-010.7)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openPlayTests(page);
    await page.getByTestId('play-runOnTheBank').click();
    const dialog = page.getByRole('dialog', { name: 'Run on the bank' });
    await dialog.getByRole('button', { name: 'Clinic' }).first().click();
    await dialog.getByRole('button', { name: 'Market' }).first().click();
    const body = await boxOf(page.getByTestId('choice-body'));
    const cards = await dialog.locator('app-choice-card button').all();
    expect(cards.length).toBeGreaterThan(6);
    for (const card of cards) {
      await card.scrollIntoViewIfNeeded();
      const box = await boxOf(card);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(body.x);
      expect(box.x + box.width).toBeLessThanOrEqual(body.x + body.width);
    }
    const start = await boxOf(page.getByTestId('choice-confirm'));
    expect(start.y + start.height).toBeLessThanOrEqual(size.height);
  });
}

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`The big strike has all of its cards in reach with four builds at ${size.width} × ${size.height} (AC-APP-010.7)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openPlayTests(page);
    await page.getByTestId('play-bigStrike').click();
    const dialog = page.getByRole('dialog', { name: 'The big strike' });
    // Four, which is as many as there are before mission 8.
    for (const name of ['Clinic', 'Market', 'Workshop', 'Bar']) {
      await dialog.getByRole('button', { name }).first().click();
    }
    const body = await boxOf(page.getByTestId('choice-body'));
    const cards = await dialog.locator('app-choice-card button').all();
    expect(cards.length).toBeGreaterThan(9);
    for (const card of cards) {
      await card.scrollIntoViewIfNeeded();
      const box = await boxOf(card);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(body.x);
      expect(box.x + box.width).toBeLessThanOrEqual(body.x + body.width);
    }
    const start = await boxOf(page.getByTestId('choice-confirm'));
    expect(start.y + start.height).toBeLessThanOrEqual(size.height);
  });
}

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`Collateral starts with the research of a building at ${size.width} × ${size.height} (REQ-APP-010)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openPlayTests(page);
    await page.getByTestId('play-collateral').click();
    const dialog = page.getByRole('dialog', { name: 'Collateral' });
    await expect(dialog).toBeVisible();
    // The buttons stay in sight while the choice scrolls.
    for (const id of ['choice-cancel', 'choice-confirm']) {
      const box = await boxOf(page.getByTestId(id));
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    }
    const body = await boxOf(page.getByTestId('choice-body'));
    for (const card of await dialog.locator('app-choice-card button').all()) {
      await card.scrollIntoViewIfNeeded();
      const box = await boxOf(card);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(body.x);
      expect(box.x + box.width).toBeLessThanOrEqual(body.x + body.width);
    }
    await dialog.getByRole('button', { name: 'Market' }).click();
    await dialog.getByRole('button', { name: 'Larger loads' }).click();
    await dialog.getByRole('button', { name: 'Supply hack' }).click();
    await page.getByTestId('choice-confirm').click();
    await expect(page.locator('canvas')).toBeVisible();
    const bonuses = await page.evaluate(() => {
      const { ng } = window as unknown as {
        ng: { getComponent(el: Element | null): { bonuses(): readonly string[] } };
      };
      return ng.getComponent(document.querySelector('app-mission-screen')).bonuses();
    });
    expect(bonuses).toEqual(['flareProtection', 'strongerWalls', 'largerLoads', 'supplyHack']);
  });
}
