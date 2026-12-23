import { expect, test, type Page } from '@playwright/test';
import { boxOf, startMission, viewportOf } from './helpers';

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

test('the goal stays clear of the pause menu and inside the screen (AC-APP-003.4)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.getByTestId('goal-start')).toBeVisible();
  const boxes = await page.evaluate(() => {
    const boxOf = (selector: string) => {
      const { x, y, width, height } = document.querySelector(selector)?.getBoundingClientRect() ?? {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      };
      return { x, y, width, height };
    };
    return {
      goal: boxOf('app-mission-goal section'),
      menu: boxOf('app-pause-menu .panel'),
      start: boxOf('[data-testid="goal-start"]'),
    };
  });
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const { goal, menu, start } = boxes;
  expect(goal.width * goal.height).toBeGreaterThan(0);
  expect(goal.x).toBeGreaterThanOrEqual(0);
  expect(goal.x + goal.width).toBeLessThanOrEqual(width);
  expect(goal.y + goal.height).toBeLessThanOrEqual(height);
  expect(start.width).toBeGreaterThanOrEqual(44);
  expect(start.height).toBeGreaterThanOrEqual(44);
  const overlaps =
    goal.x < menu.x + menu.width &&
    menu.x < goal.x + goal.width &&
    goal.y < menu.y + menu.height &&
    menu.y < goal.y + goal.height;
  expect(overlaps, JSON.stringify({ goal, menu })).toBe(false);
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
  await page.waitForTimeout(2500);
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
