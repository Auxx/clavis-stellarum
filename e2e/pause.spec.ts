import { expect, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  emptyQueue,
  goHome,
  PHONE_SIZES,
  postNotices,
  pictureOf,
  press,
  readQuestion,
  setDebugSections,
  slidIn,
  startMission,
  viewportOf,
  watchPicture,
  startZoom,
} from './helpers';

/** Where the tank is on the screen: two tiles below the middle of `B`, at (8.5, 32.5). */
function tankOnScreen(page: Page, isMobile: boolean) {
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  return { zoom, x: isMobile ? width / 2 : 8.5 * zoom, y: height / 2 + 2 * zoom };
}

/** Presses a button the way the device does. */
function activate(page: Page, isMobile: boolean, testId: string) {
  const button = page.getByTestId(testId);
  return isMobile ? button.tap() : button.click();
}

test('an order given while paused is carried out on continuing (AC-MIS-004.1, AC-MIS-004.2)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  const toggle = page.getByTestId('pause-toggle');
  await expect(toggle).toHaveText('Pause');
  await activate(page, isMobile, 'pause-toggle');
  await expect(toggle).toHaveText('Continue');

  const tank = tankOnScreen(page, isMobile);
  const target = { x: tank.x + 3 * tank.zoom, y: tank.y + 2 * tank.zoom };
  await press(page, isMobile, tank);
  await expect(page.getByTestId('action-stop')).toBeEnabled();
  const selected = await pictureOf(page);
  const markShown = await watchPicture(page, target);
  if (isMobile) await page.touchscreen.tap(target.x, target.y);
  else await page.mouse.click(target.x, target.y, { button: 'right' });
  // The mark of the order shows.
  await markShown();
  // Once it has faded, the picture is as before: the tank hasn't moved.
  await expect.poll(() => pictureOf(page), { timeout: 10_000 }).toBe(selected);

  await activate(page, isMobile, 'pause-toggle');
  await expect(toggle).toHaveText('Pause');
  await expect.poll(() => pictureOf(page)).not.toBe(selected);
});

test('the space bar pauses and continues (AC-MIS-004.1)', async ({ page }) => {
  await startMission(page);
  const toggle = page.getByTestId('pause-toggle');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Continue');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Pause');
});

test('Escape clears the selection, and only then pauses and continues (AC-MIS-004.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await startMission(page);
  const toggle = page.getByTestId('pause-toggle');
  const dialog = page.getByRole('dialog', { name: 'Game paused' });
  const stop = page.getByTestId('action-stop');
  await press(page, false, tankOnScreen(page, false));
  await expect(stop).toBeEnabled();

  await page.keyboard.press('Escape');
  await expect(stop).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(toggle).toHaveText('Pause');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(toggle).toHaveText('Continue');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(toggle).toHaveText('Pause');
});

test('the space bar only pauses while a button of the interface has the focus (AC-MIS-004.1)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await startMission(page, 'buildings');
  const at = await goHome(page);
  // The finished barracks of blue stands on 5..6 x 8..9.
  await press(page, false, at(6, 9));
  await emptyQueue(page);
  const make = page.getByTestId('make-rifleInfantry');
  await make.click();
  await expect(page.getByTestId('queued-0')).toBeVisible();
  await expect(page.getByTestId('queued-1')).toHaveCount(0);
  await expect(make).toBeFocused();
  await page.keyboard.press('Space');
  const toggle = page.getByTestId('pause-toggle');
  await expect(toggle).toHaveText('Continue');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Pause');
  // A press of the button would have shown a second one by now.
  await page.waitForTimeout(500);
  await expect(page.getByTestId('queued-1')).toHaveCount(0);
});

test('the pause button keeps the focus, and the space bar continues after cancelling (AC-MIS-004.4)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await startMission(page);
  const toggle = page.getByTestId('pause-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toBeFocused();
  // The other buttons of the menu take the space bar themselves.
  await page.getByTestId('pause-restart').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pause-cancel')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pause-restart')).toBeVisible();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveText('Continue');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Pause');
});

test('restart asks first and starts the same scenario again (AC-MIS-004.4)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  const start = await pictureOf(page);
  const tank = tankOnScreen(page, isMobile);
  await press(page, isMobile, tank);
  await expect.poll(() => pictureOf(page)).not.toBe(start);

  await activate(page, isMobile, 'pause-toggle');
  await activate(page, isMobile, 'pause-restart');
  await expect(page.getByText('Restart the mission?')).toBeVisible();
  await activate(page, isMobile, 'pause-cancel');
  await expect(page.getByTestId('pause-restart')).toBeVisible();

  await activate(page, isMobile, 'pause-restart');
  await readQuestion(page);
  await activate(page, isMobile, 'pause-confirm');
  // A play test runs at once again, without its goal (AC-APP-008.3).
  await expect(page.getByTestId('goal-start')).toHaveCount(0);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
  await expect(page.getByTestId('action-stop')).toHaveCount(0);
  await expect.poll(() => pictureOf(page)).toBe(start);
});

test('leave asks first and goes back to the start screen (AC-MIS-004.4)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  await activate(page, isMobile, 'pause-toggle');
  await activate(page, isMobile, 'pause-leave');
  await expect(page.getByText('Leave the mission?')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await readQuestion(page);
  await activate(page, isMobile, 'pause-confirm');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Practice battle' })).toBeVisible();
});

/** Whether the first button is left of the second, and beside it. */
async function expectLeftOf(page: Page, left: string, right: string) {
  const first = await boxOf(page.getByTestId(left));
  const second = await boxOf(page.getByTestId(right));
  expect(first.x + first.width).toBeLessThanOrEqual(second.x);
  expect(second.y).toBe(first.y);
}

test('Cancel is left of Restart and of Leave (AC-APP-003.6)', async ({ page, isMobile }) => {
  await startMission(page);
  await activate(page, isMobile, 'pause-toggle');
  for (const choice of ['pause-restart', 'pause-leave']) {
    await activate(page, isMobile, choice);
    await expectLeftOf(page, 'pause-cancel', 'pause-confirm');
    await activate(page, isMobile, 'pause-cancel');
  }
});

/** Whether the first button is above the second, clear of it. */
async function expectAbove(page: Page, above: string, below: string) {
  const first = await boxOf(page.getByTestId(above));
  const second = await boxOf(page.getByTestId(below));
  expect(first.y + first.height).toBeLessThanOrEqual(second.y);
}

test('Continue is at the bottom, and Restart and Leave at the top (AC-MIS-004.6)', async ({
  page,
  isMobile,
}) => {
  // With goals, so that there are three rows on every screen.
  await startMission(page, 'arrival-fee');
  await activate(page, isMobile, 'pause-toggle');
  for (const choice of ['pause-restart', 'pause-leave']) {
    await expectAbove(page, choice, 'pause-settings');
  }
  await expectAbove(page, 'pause-settings', 'pause-continue');
});

test('Settings is left of Continue on a low screen, below Restart and Leave (AC-APP-003.6, AC-MIS-004.6)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The low screens are phones');
  await page.setViewportSize({ width: 640, height: 360 });
  await startMission(page, 'buildings');
  await page.getByTestId('pause-toggle').tap();
  await expectLeftOf(page, 'pause-settings', 'pause-continue');
  for (const choice of ['pause-restart', 'pause-leave']) {
    await expectAbove(page, choice, 'pause-settings');
  }
});

/**
 * Presses twice in the middle of the box, and says where. With the pause of a person between, or
 * the second press could come before the page has drawn what the first one changed.
 */
async function doublePress(
  page: Page,
  isMobile: boolean,
  box: { x: number; y: number; width: number; height: number },
) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const once = () => (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await once();
  await page.waitForTimeout(100);
  await once();
  return { x, y };
}

test('a double press on "Leave" leaves the question open (AC-APP-003.7)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  await activate(page, isMobile, 'pause-toggle');
  const leave = await boxOf(page.getByTestId('pause-leave'));
  await doublePress(page, isMobile, leave);
  await expect(page.getByText('Leave the mission?')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
});

test('a double press on "Cancel" leaves the mission paused (AC-MIS-004.7)', async ({
  page,
  isMobile,
}) => {
  // With goals. On a low screen without them, "Cancel" is over "Settings".
  await startMission(page, 'arrival-fee');
  await activate(page, isMobile, 'pause-toggle');
  await activate(page, isMobile, 'pause-leave');
  const cancel = await boxOf(page.getByTestId('pause-cancel'));
  const { x, y } = await doublePress(page, isMobile, cancel);
  // The second press has landed on Continue.
  const resume = await boxOf(page.getByTestId('pause-continue'));
  expect(x).toBeGreaterThan(resume.x);
  expect(x).toBeLessThan(resume.x + resume.width);
  expect(y).toBeGreaterThan(resume.y);
  expect(y).toBeLessThan(resume.y + resume.height);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Continue');
});

/**
 * The menu, or the debug panel, is inside the screen, clear of the other parts, with buttons
 * big enough. Measured in one go, because every question to the page waits for a frame of the
 * map.
 */
async function expectClear(
  page: Page,
  others: readonly string[],
  host: 'app-pause-menu' | 'app-debug-overlay' = 'app-pause-menu',
) {
  const { menu, buttons, parts } = await page.evaluate(
    async ([selectors, host]) => {
      // Until what was pressed shows.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const boxesOf = (selector: string) =>
        [...document.querySelectorAll(selector)].map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { selector, x, y, width, height };
        });
      return {
        menu: boxesOf(`${host} .panel`)[0],
        buttons: boxesOf(`${host} button`),
        parts: selectors.map(boxesOf),
      };
    },
    [others, host] as const,
  );
  if (!menu) throw new Error('no menu');
  const { width, height } = viewportOf(page);
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(width);
  expect(menu.y + menu.height).toBeLessThanOrEqual(height);
  parts.forEach((boxes, i) => expect(boxes.length, others[i]).toBeGreaterThan(0));
  for (const box of parts.flat()) {
    expect(box.width * box.height, box.selector).toBeGreaterThan(0);
    const overlaps =
      menu.x < box.x + box.width &&
      box.x < menu.x + menu.width &&
      menu.y < box.y + box.height &&
      box.y < menu.y + menu.height;
    expect(overlaps, JSON.stringify({ menu, box })).toBe(false);
  }
  expect(buttons.length).toBeGreaterThan(0);
  for (const box of buttons) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(menu.x + menu.width);
  }
}

/** Enough alerts to fill the list. */
const ALERTS = Array.from({ length: 6 }, () => ({
  urgency: 'alert' as const,
  text: 'Substrate refinery under attack',
  place: { x: 5, y: 5 },
}));

/** What the pause menu and the debug panel must leave free, whatever is selected. */
const PARTS = [
  'app-resource-bar dl',
  ...['box', 'home'].map((name) => `[data-testid="action-${name}"]`),
  '[data-testid="pause-toggle"]',
];

for (const { width, height } of PHONE_SIZES) {
  test(`the pause menu is clear of the rest of the interface at ${width} × ${height} (AC-APP-003.2, AC-APP-003.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    // Without the debug panel, which goes over the dialog.
    await startMission(page, 'buildings');
    // With nothing selected.
    await page.getByTestId('pause-toggle').tap();
    await expectClear(page, PARTS);
    await page.getByTestId('pause-leave').tap();
    await expectClear(page, PARTS);
    await expect(page.getByTestId('pause-confirm')).toHaveText('Leave');
    await page.getByTestId('pause-cancel').tap();
    await page.getByTestId('pause-restart').tap();
    await expectClear(page, PARTS);
    await page.getByTestId('pause-toggle').tap();
    await expect(page.locator('app-pause-menu .panel')).toHaveCount(0);
  });

  // The finished camp centre and the finished barracks, with what each shows. A test for each,
  // because together they take too long for one on a busy computer.
  for (const { name, tile, panel } of [
    { name: 'construction menu', tile: [2.5, 2.5], panel: 'app-construction-menu section' },
    { name: 'production panel', tile: [6, 9], panel: 'app-production-panel section' },
  ] as const) {
    test(`the pause menu and the debug panel are clear of the ${name} at ${width} × ${height} (AC-APP-003.2, AC-APP-003.4)`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'The narrow and low screens are phones');
      await page.setViewportSize({ width, height });
      await startMission(page, 'buildings', { debug: true });
      const at = await goHome(page);
      const building = at(tile[0], tile[1]);
      test.skip(building.y > height, 'The barracks is below the edge of the lowest screen');
      await setDebugSections(page, false);
      await press(page, true, building);
      await expect(page.locator(panel)).toBeVisible();
      await slidIn(page);
      // With every section open, the debug panel is as high as it gets.
      await setDebugSections(page, true);
      const others = [...PARTS, panel, '[data-testid="action-clear"]'];
      await expectClear(page, others, 'app-debug-overlay');
      await page.getByTestId('pause-toggle').tap();
      // On a narrow phone it makes way for the panel, and the button still continues.
      if (width <= 640) await expect(page.locator('app-pause-menu .panel')).toBeHidden();
      else await expectClear(page, others);
      await page.getByTestId('pause-toggle').tap();
      await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');
    });
  }

  test(`the pause menu is clear of the flare warning at ${width} × ${height}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await startMission(page);
    await postNotices(page, {
      urgency: 'warning',
      text: 'Flare now, 30 s, 12 units in the open',
    });
    const others = ['[data-testid="notice-warning"]'];
    await page.getByTestId('pause-toggle').tap();
    await expectClear(page, others);
    await page.getByTestId('pause-restart').tap();
    await expectClear(page, others);
  });

  test(`the debug panel is clear of the notifications at ${width} × ${height} (AC-APP-006.1)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await startMission(page, 'test-mission', { debug: true });
    await page.getByTestId('debug-section-resources').tap();
    await expect(page.getByTestId('debug-add-water')).toBeAttached();
    await postNotices(page, ...ALERTS);
    const others = ['[data-testid="pause-toggle"]', '[data-testid="notifications"]'];
    await expectClear(page, others, 'app-debug-overlay');
    // Still of use: at least a heading fits.
    expect((await boxOf(page.locator('app-debug-overlay .panel'))).height).toBeGreaterThan(44);
    await page.getByTestId('pause-toggle').tap();
    await expectClear(page, others, 'app-debug-overlay');
  });

  test(`everything in the debug panel can be scrolled to at ${width} × ${height} (AC-APP-006.1)`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
    await page.setViewportSize({ width, height });
    await startMission(page, 'buildings', { debug: true });
    await page.getByTestId('debug-section-resources').tap();
    await page.getByTestId('debug-section-view').tap();
    await page.getByTestId('pause-toggle').tap();
    const last = page.getByTestId('debug-hide-fog');
    await expect(last).toBeAttached();
    const before = await pictureOf(page);
    const panel = await boxOf(page.locator('app-debug-overlay .panel'));
    const finger = { x: panel.x + panel.width / 2, y: panel.y + panel.height - 10 };
    await expect(async () => {
      await drag(page, finger, { x: finger.x, y: panel.y + 10 }, 0, 100);
      const button = await boxOf(last);
      expect(button.y + button.height).toBeLessThanOrEqual(panel.y + panel.height);
    }).toPass();
    // The map under it has stayed where it was.
    expect(await pictureOf(page)).toBe(before);
  });
}
