import { expect, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  PHONE_SIZES,
  pictureOf,
  press,
  startMission,
  viewportOf,
  startZoom,
} from './helpers';

test('the mission opens paused behind its goal, and closing it starts the mission (AC-MIS-001.4)', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice battle' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  const goal = page.locator('app-mission-goal');
  await expect(goal).toContainText(
    "Set up a camp, survive red's raids and destroy its camp centre.",
  );
  await expect(page.getByTestId('pause-toggle')).toHaveCount(0);
  await page.getByTestId('goal-start').click();
  await expect(page.getByTestId('goal-start')).toHaveCount(0);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
});

/** Opens the test mission, which shows its goal. */
async function openGoal(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice battle' }).click();
  await expect(page.getByTestId('goal-start')).toBeVisible();
}

/** Where blue's tank is on the screen, two tiles below the middle of `B`, beside the goal. */
async function tankBesideGoal(page: Page, isMobile: boolean) {
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  const tank = { x: isMobile ? width / 2 : 8.5 * zoom, y: height / 2 + 2 * zoom };
  const goal = await boxOf(page.locator('app-mission-goal section'));
  const inside =
    tank.x >= goal.x &&
    tank.x <= goal.x + goal.width &&
    tank.y >= goal.y &&
    tank.y <= goal.y + goal.height;
  expect(inside, JSON.stringify({ tank, goal })).toBe(false);
  return tank;
}

/** The goal and its button are inside the screen, and the button is big enough to press. */
async function expectGoalClear(page: Page) {
  await openGoal(page);
  const { width, height } = viewportOf(page);
  const goal = await boxOf(page.locator('app-mission-goal section'));
  expect(goal.x).toBeGreaterThanOrEqual(0);
  expect(goal.y).toBeGreaterThanOrEqual(0);
  expect(goal.x + goal.width).toBeLessThanOrEqual(width);
  expect(goal.y + goal.height).toBeLessThanOrEqual(height);
  const start = await boxOf(page.getByTestId('goal-start'));
  expect(start.width).toBeGreaterThanOrEqual(44);
  expect(start.height).toBeGreaterThanOrEqual(44);
}

test('the goal is inside the screen, with a button to press (AC-APP-003.4)', async ({ page }) => {
  await expectGoalClear(page);
});

for (const { width, height } of PHONE_SIZES) {
  test(`the goal is inside a screen of ${width} × ${height} (AC-APP-003.2, AC-APP-003.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await expectGoalClear(page);
  });
}

test('nothing but Start works while the goal shows (AC-MIS-001.5)', async ({ page, isMobile }) => {
  await openGoal(page);
  const tank = await tankBesideGoal(page, isMobile);
  const before = await pictureOf(page);
  const expectUntouched = async () => {
    expect(await pictureOf(page)).toBe(before);
    await expect(page.getByTestId('action-stop')).toHaveCount(0);
    await expect(page.getByTestId('action-clear')).toHaveCount(0);
  };

  await press(page, isMobile, tank);
  await expectUntouched();
  const to = { x: tank.x + 100, y: tank.y + 100 };
  if (isMobile) await drag(page, tank, to, 0, 100);
  else {
    await page.mouse.move(tank.x, tank.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  }
  await expectUntouched();
  // Held long enough for the map to move.
  for (const key of ['KeyD', 'ArrowDown']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
  }
  await page.keyboard.press('Escape');
  await expectUntouched();

  await page.getByTestId('goal-start').click();
  await expect(page.getByTestId('goal-start')).toHaveCount(0);
  await press(page, isMobile, tank);
  await expect(page.getByTestId('action-stop')).toBeEnabled();
});

test('turning the wheel with Ctrl over the goal does not zoom the page (AC-APP-003.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no touchpad');
  await openGoal(page);
  const tank = await tankBesideGoal(page, isMobile);
  const prevented = page.evaluate(
    () =>
      new Promise<boolean>((resolve) =>
        window.addEventListener('wheel', (event) => resolve(event.defaultPrevented), {
          once: true,
        }),
      ),
  );
  await page.mouse.move(tank.x, tank.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  expect(await prevented).toBe(true);
});

test('the Tab key reaches only Start while the goal shows (AC-MIS-001.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openGoal(page);
  await expect(page.getByTestId('goal-start')).toBeFocused();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const onStart = await page.evaluate(
      () =>
        document.activeElement === document.body ||
        document.activeElement?.getAttribute('data-testid') === 'goal-start',
    );
    expect(onStart).toBe(true);
  }
});

for (const key of ['Enter', 'Space']) {
  test(`${key} starts the mission, also after a click beside the goal (AC-MIS-001.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Phones have no keyboard');
    await openGoal(page);
    await expect(page.getByTestId('goal-start')).toBeFocused();
    await press(page, isMobile, await tankBesideGoal(page, isMobile));
    await expect(page.getByTestId('goal-start')).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.getByTestId('goal-start')).toHaveCount(0);
    await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
  });
}

/** Starts a development scenario that ends within seconds. */
async function playToTheEnd(page: Page, scenario: string) {
  await startMission(page, `/?scenario=${scenario}`);
  await expect(page.getByTestId('result-outcome')).toBeVisible({ timeout: 20_000 });
}

test('winning stops the mission and shows the result (AC-MIS-003.1, 003.3)', async ({ page }) => {
  await playToTheEnd(page, 'ending-won');
  await expect(page.getByTestId('result-outcome')).toHaveText('Mission won');
  await expect(page.getByTestId('result-time')).toHaveText(/^\d+:\d\d$/);
  await expect(page.getByTestId('result-lost')).toHaveText('0');
  await expect(page.getByTestId('result-destroyed')).toHaveText('0');
  // Nothing under it can be pressed, and nothing offers to continue.
  await expect(page.getByTestId('pause-toggle')).toHaveCount(0);

  // It stays still, whatever the player does.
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

test('losing shows the result with the units lost (AC-MIS-003.2, 003.3)', async ({ page }) => {
  await playToTheEnd(page, 'ending-lost');
  await expect(page.getByTestId('result-outcome')).toHaveText('Mission lost');
  await expect(page.getByTestId('result-lost')).toHaveText('1');

  // With buttons big enough, inside the screen (AC-APP-003.4).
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
  await expect(page.getByTestId('result-outcome')).toBeVisible({ timeout: 20_000 });
});

test('the start screen button returns to the start screen (AC-MIS-003.4)', async ({ page }) => {
  await playToTheEnd(page, 'ending-won');
  await page.getByTestId('result-leave').click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Practice battle' })).toBeVisible();
});
