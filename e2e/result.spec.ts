import { expect, test, type Page } from '@playwright/test';
import { boxOf, PHONE_SIZES, startMission, viewportOf } from './helpers';

test('the mission opens paused behind its goal, and closing it starts the mission (AC-MIS-001.4)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
  const goal = page.locator('app-mission-goal');
  await expect(goal).toContainText(
    "Set up a camp, survive red's raids and destroy its camp centre.",
  );
  await expect(page.getByTestId('pause-toggle')).toHaveText('Continue');
  await page.getByTestId('goal-start').click();
  await expect(page.getByTestId('goal-start')).toHaveCount(0);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
});

/** The goal is inside the screen and clear of everything else that can be pressed. */
async function expectGoalClear(page: Page, isMobile: boolean) {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByTestId('goal-start')).toBeVisible();
  const { width, height } = viewportOf(page);
  const goal = await boxOf(page.locator('app-mission-goal section'));
  expect(goal.x).toBeGreaterThanOrEqual(0);
  expect(goal.y).toBeGreaterThanOrEqual(0);
  expect(goal.x + goal.width).toBeLessThanOrEqual(width);
  expect(goal.y + goal.height).toBeLessThanOrEqual(height);
  const start = await boxOf(page.getByTestId('goal-start'));
  expect(start.width).toBeGreaterThanOrEqual(44);
  expect(start.height).toBeGreaterThanOrEqual(44);
  const others = [
    'app-resource-bar dl',
    'app-pause-menu .panel',
    // Only a touch screen has a button to draw a box.
    ...['clear', 'stop', ...(isMobile ? ['box'] : []), 'home'].map(
      (name) => `[data-testid="action-${name}"]`,
    ),
  ];
  for (const selector of others) {
    const other = await boxOf(page.locator(selector));
    const overlaps =
      goal.x < other.x + other.width &&
      other.x < goal.x + goal.width &&
      goal.y < other.y + other.height &&
      other.y < goal.y + goal.height;
    expect(overlaps, JSON.stringify({ selector, goal, other })).toBe(false);
  }
}

test('the goal is clear of the rest of the interface (AC-APP-003.4)', async ({
  page,
  isMobile,
}) => {
  await expectGoalClear(page, isMobile);
});

for (const { width, height } of PHONE_SIZES) {
  test(`the goal is clear of the rest of the interface at ${width} × ${height} (AC-APP-003.2, AC-APP-003.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await expectGoalClear(page, isMobile);
  });
}

test('Enter closes the goal and starts the mission (AC-MIS-001.4)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByTestId('goal-start')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('goal-start')).toHaveCount(0);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
});

/** Starts a development scenario that ends within seconds. */
async function playToTheEnd(page: Page, scenario: string) {
  await startMission(page, `/?scenario=${scenario}`);
  await expect(page.getByTestId('result-outcome')).toBeVisible({ timeout: 60_000 });
}

test('winning stops the mission and shows the result (AC-MIS-003.1, 003.3)', async ({ page }) => {
  await playToTheEnd(page, 'ending-won');
  await expect(page.getByTestId('result-outcome')).toHaveText('Mission won');
  await expect(page.getByTestId('result-time')).toHaveText(/^\d+:\d\d$/);
  await expect(page.getByTestId('result-lost')).toHaveText('0');
  await expect(page.getByTestId('result-destroyed')).toHaveText('0');
  // Nothing under it can be pressed, and nothing offers to continue.
  await expect(page.getByTestId('pause-toggle')).toHaveCount(0);
});

test('losing shows the result with the units lost (AC-MIS-003.2, 003.3)', async ({ page }) => {
  await playToTheEnd(page, 'ending-lost');
  await expect(page.getByTestId('result-outcome')).toHaveText('Mission lost');
  await expect(page.getByTestId('result-lost')).toHaveText('1');
});

test('the result stays still, whatever the player does (AC-MIS-003.3)', async ({ page }) => {
  await playToTheEnd(page, 'ending-won');
  const time = await page.getByTestId('result-time').textContent();
  // Pressed by a player who was still playing, at once and later.
  for (let i = 0; i < 5; i++) {
    for (const key of ['Space', 'Enter', 'Escape', 'KeyD']) await page.keyboard.press(key);
    await page.waitForTimeout(400);
  }
  // Only the two buttons can be reached with the keyboard.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(
      () =>
        document.activeElement === document.body ||
        !!document.activeElement?.closest('app-result-screen'),
    );
    expect(inside).toBe(true);
  }
  await expect(page.getByTestId('result-time')).toHaveText(time ?? '');
  await expect(page.getByTestId('result-outcome')).toHaveText('Mission won');
});

test('the result has buttons big enough, inside the screen (AC-APP-003.4)', async ({ page }) => {
  await playToTheEnd(page, 'ending-lost');
  const { width, height } = viewportOf(page);
  for (const name of ['again', 'leave']) {
    const box = await boxOf(page.getByTestId(`result-${name}`));
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
});

test('play again starts the same mission anew (AC-MIS-003.4)', async ({ page }) => {
  await playToTheEnd(page, 'ending-lost');
  await page.getByTestId('result-again').click();
  await expect(page.getByTestId('result-outcome')).toHaveCount(0);
  await expect(page.locator('canvas')).toBeVisible();
  // A new mission that ends the same way.
  await expect(page.getByTestId('result-outcome')).toBeVisible({ timeout: 60_000 });
});

test('the start screen button returns to the start screen (AC-MIS-003.4)', async ({ page }) => {
  await playToTheEnd(page, 'ending-won');
  await page.getByTestId('result-leave').click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start test mission' })).toBeVisible();
});
