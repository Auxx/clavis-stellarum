import { expect, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  pictureOf,
  postNotices,
  setSafeAreaInsets,
  startMission,
  viewportOf,
  startZoom,
} from './helpers';

/** Where the tank is on the screen: two tiles below the middle of `B`, at (8.5, 32.5). */
function tankOnScreen(page: Page, isMobile: boolean) {
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  return { zoom, x: isMobile ? width / 2 : 8.5 * zoom, y: height / 2 + 2 * zoom };
}

async function selectTank(page: Page, isMobile: boolean) {
  const tank = tankOnScreen(page, isMobile);
  if (isMobile) await page.touchscreen.tap(tank.x, tank.y);
  else await page.mouse.click(tank.x, tank.y);
  await expect(page.getByTestId('action-stop')).toBeEnabled();
  return tank;
}

test('the buttons stop and clear a selection on a phone (AC-CTL-001.6, AC-CTL-002.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The buttons are for touch');
  await startMission(page);
  const stop = page.getByTestId('action-stop');
  const clear = page.getByTestId('action-clear');
  await expect(stop).toHaveCount(0);
  await expect(clear).toHaveCount(0);

  const tank = await selectTank(page, true);
  // Not so soon that it makes a double tap.
  await page.waitForTimeout(400);
  await page.touchscreen.tap(tank.x + 3 * tank.zoom, tank.y + 2 * tank.zoom);
  await page.waitForTimeout(300);
  await stop.tap();
  // The mark of the order has gone by now, and the tank is still.
  await page.waitForTimeout(700);
  const stopped = await pictureOf(page);
  await page.waitForTimeout(600);
  expect(await pictureOf(page)).toBe(stopped);
  await expect(stop).toBeEnabled();
  await expect(clear).toBeEnabled();

  await clear.tap();
  await expect(stop).toHaveCount(0);
  await expect(clear).toHaveCount(0);
  // The ring and the health bar are gone.
  await expect.poll(() => pictureOf(page)).not.toBe(stopped);
});

test('a left click on empty ground clears the selection on a desktop (AC-CTL-001.6)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A tap on the ground is an order to selected units');
  await startMission(page);
  const tank = await selectTank(page, false);
  await expect(page.getByTestId('action-clear')).toBeEnabled();
  // Not so soon that it makes a double click.
  await page.waitForTimeout(400);
  await page.mouse.click(tank.x + 3 * tank.zoom, tank.y + 2 * tank.zoom);
  await expect(page.getByTestId('action-clear')).toHaveCount(0);
  await expect(page.getByTestId('action-stop')).toHaveCount(0);
});

test('the buttons are at least 44 × 44 CSS pixels and inside the screen (AC-APP-003.4)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  await selectTank(page, isMobile);
  const names = isMobile ? ['clear', 'stop', 'box', 'home'] : ['clear', 'stop', 'home'];
  const size = viewportOf(page);
  for (const name of names) {
    const box = await boxOf(page.getByTestId(`action-${name}`));
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  // Only touch screens need a button for box selection.
  if (!isMobile) await expect(page.getByTestId('action-box')).toHaveCount(0);
});

test('the buttons keep clear of the notch and the system bars (AC-APP-003.4)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
  await setSafeAreaInsets(page, { top: 50, right: 30, bottom: 20, left: 40 });
  await startMission(page);
  const size = viewportOf(page);
  for (const button of await page.locator('app-action-bar button').all()) {
    const box = await boxOf(button);
    expect(box.x).toBeGreaterThanOrEqual(40);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width - 30);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height - 20);
  }
});

test('a button over the map does not pan, select or order (AC-CTL-003.3)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile && browserName !== 'chromium', 'Needs touch input through CDP');
  await startMission(page);
  // A selected unit, so that a tap or click that got through would give it an order.
  await selectTank(page, isMobile);
  const size = viewportOf(page);
  const home = await boxOf(page.getByTestId('action-home'));
  const from = { x: home.x + home.width / 2, y: home.y + home.height / 2 };
  const over = { x: size.width / 2, y: size.height / 3 };
  const before = await pictureOf(page);

  if (isMobile) {
    await page.getByTestId('action-home').tap();
    await drag(page, from, over);
  } else {
    await page.getByTestId('action-home').click();
    for (const button of ['left', 'middle', 'right'] as const) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button });
      await page.mouse.move(over.x, over.y, { steps: 5 });
      await page.mouse.up({ button });
    }
  }
  // Time for an order to move the tank, or a pan to show.
  await page.waitForTimeout(600);
  expect(await pictureOf(page)).toBe(before);
  await expect(page.getByTestId('action-stop')).toBeEnabled();
});

/** Where the mobile camp is on the screen: on `B`, at (8.5, 32.5), the middle of the screen on a phone. */
function campOnScreen(page: Page, isMobile: boolean) {
  const { width, height } = viewportOf(page);
  return { x: isMobile ? width / 2 : 8.5 * startZoom(page), y: height / 2 };
}

test('a mobile camp is deployed after a preview, and the camp button then finds the camp centre (AC-BLD-001.1, AC-MAP-002.5)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  const press = (testId: string) => {
    const button = page.getByTestId(testId);
    return isMobile ? button.tap() : button.click();
  };
  const deploy = page.getByTestId('deploy-start');
  const confirm = page.getByTestId('deploy-confirm');
  const cancel = page.getByTestId('deploy-cancel');
  await expect(deploy).toHaveCount(0);

  const camp = campOnScreen(page, isMobile);
  if (isMobile) await page.touchscreen.tap(camp.x, camp.y);
  else await page.mouse.click(camp.x, camp.y);
  await expect(deploy).toBeVisible();
  const selected = await pictureOf(page);

  // The preview shows the space and the area, and can be cancelled.
  await press('deploy-start');
  await expect(confirm).toBeEnabled();
  await expect(cancel).toBeVisible();
  await expect(deploy).toHaveCount(0);
  const previewing = await pictureOf(page);
  expect(previewing).not.toBe(selected);
  // On the other side of the global actions, and at least 44 × 44.
  const confirmBox = await boxOf(confirm);
  const homeBox = await boxOf(page.getByTestId('action-home'));
  expect(confirmBox.height).toBeGreaterThanOrEqual(44);
  expect(confirmBox.x).toBeGreaterThanOrEqual(homeBox.x + homeBox.width);
  await press('deploy-cancel');
  await expect(deploy).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await expect.poll(() => pictureOf(page)).toBe(selected);

  // Confirming replaces the mobile camp with a camp centre that is still rising.
  await press('deploy-start');
  await press('deploy-confirm');
  await expect(confirm).toHaveCount(0);
  await expect(deploy).toHaveCount(0);
  await expect(page.getByTestId('action-stop')).toHaveCount(0);
  await expect.poll(() => pictureOf(page)).not.toBe(previewing);
  await expect.poll(() => pictureOf(page)).not.toBe(selected);

  // The camp button still takes the camera to the camp.
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  const moved = await pictureOf(page);
  await press('action-home');
  await expect.poll(() => pictureOf(page)).not.toBe(moved);
});

test('there is no camp button in a mission without a camp (AC-MAP-002.5)', async ({
  page,
  isMobile,
}) => {
  await startMission(page, '/?scenario=arrival-fee');
  await expect(page.getByTestId('pause-toggle')).toBeVisible();
  await expect(page.getByTestId('action-box')).toHaveCount(isMobile ? 1 : 0);
  // Longer than the buttons take to follow the mission.
  await page.waitForTimeout(600);
  await expect(page.getByTestId('action-home')).toHaveCount(0);
});

test('an alert leaves the deploy buttons free on the smallest screen (AC-APP-003.2)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The smallest screen is a phone');
  await page.setViewportSize({ width: 360, height: 640 });
  await startMission(page);
  const camp = campOnScreen(page, true);
  await page.touchscreen.tap(camp.x, camp.y);
  await page.getByTestId('deploy-start').tap();
  const cancel = await boxOf(page.getByTestId('deploy-cancel'));

  await postNotices(page, {
    urgency: 'alert',
    text: 'Mobile camp under attack',
    place: { x: 5, y: 5 },
  });
  const alert = await boxOf(page.getByTestId('notice-open'));
  expect(alert.height).toBeGreaterThanOrEqual(44);
  expect(alert.x).toBeGreaterThanOrEqual(0);
  const apart = alert.x >= cancel.x + cancel.width || alert.y + alert.height <= cancel.y;
  expect(apart, JSON.stringify({ alert, cancel })).toBe(true);
});

test('a radio message leaves the map beside it free (AC-STO-002.2)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The list takes most of the width only on a phone');
  await page.setViewportSize({ width: 360, height: 640 });
  await startMission(page);
  await postNotices(page, { urgency: 'info', title: 'Anselm Dietz', text: 'x '.repeat(45) });
  const list = await boxOf(page.getByTestId('notifications'));
  const canvas = page.locator('canvas');
  const isMap = (x: number, y: number) =>
    canvas.evaluate((el, [px = 0, py = 0]) => document.elementFromPoint(px, py) === el, [x, y]);
  const middle = list.y + list.height / 2;
  expect(await isMap(list.x + list.width / 2, middle)).toBe(false);
  expect(await isMap(list.x - 4, middle)).toBe(true);
  expect(await isMap(list.x + list.width / 2, list.y + list.height + 4)).toBe(true);
});
