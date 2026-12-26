import { expect, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  goHome,
  missionCanvas,
  pictureOf,
  press,
  screenPlaces,
  slidIn,
  startMission,
  startZoom,
  viewportOf,
} from './helpers';

/** Where a place on the map is on the screen, with the camera where the mission starts. */
function onScreen(page: Page, isMobile: boolean, x: number, y: number) {
  const { width, height } = viewportOf(page);
  // The mobile camp stands on `B`, at (8.5, 32.5), which is the middle of a phone's screen.
  // A desktop screen is wide enough for the map's edge to hold the view to the left.
  const zoom = startZoom(page);
  const middle = isMobile ? { x: width / 2, column: 8.5 } : { x: 0, column: 0 };
  return { x: middle.x + (x - middle.column) * zoom, y: height / 2 + (y - 32.5) * zoom };
}

/** Starts the mission, deploys the mobile camp where it stands and selects the camp centre. */
async function deploy(page: Page, isMobile: boolean) {
  await startMission(page);
  const camp = onScreen(page, isMobile, 8.5, 32.5);
  await press(page, isMobile, camp);
  await page.getByTestId('deploy-start').click();
  await page.getByTestId('deploy-confirm').click();
  // The camp centre is there from the next tick. Selected while it rises, it shows its
  // progress, and then the menu.
  await expect(async () => {
    await press(page, isMobile, camp);
    await expect(page.locator('app-notification-area progress')).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(page.locator('app-construction-menu section')).toBeVisible({ timeout: 15_000 });
}

/** Placing closed the menu and cleared the selection, so the map is free (AC-BLD-002.12). */
async function expectMapFree(page: Page) {
  await expect(page.locator('app-construction-menu section')).toHaveCount(0);
  await expect(page.getByTestId('action-clear')).toHaveCount(0);
}

test('a fuel plant is dragged into place on a phone, confirmed and rises (AC-BLD-002.4, 002.5)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await deploy(page, true);
  const fuelPlant = page.getByTestId('build-fuelPlant');
  await expect(page.getByTestId('build-barracks')).toBeDisabled();
  await expect(page.getByTestId('build-barracks')).toContainText('Needs fuel plant first');
  await expect(fuelPlant).toBeEnabled();
  for (const button of await page.locator('app-construction-menu button').all()) {
    const box = await boxOf(button);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewportOf(page).width);
  }
  await fuelPlant.tap();

  // It appears in the middle of the screen, which the camp centre takes.
  const confirm = page.getByTestId('build-confirm');
  await expect(confirm).toBeDisabled();
  await expect(page.getByTestId('notice-info')).toContainText('Something is in the way');
  const before = await pictureOf(page);
  const dragTo = (from: number, to: number) =>
    drag(page, onScreen(page, true, from, 33), onScreen(page, true, to, 33), 0, 200);
  await dragTo(9, 12);
  await expect(confirm).toBeEnabled();
  expect(await pictureOf(page)).not.toBe(before);
  // Dragging it back shows that the map stayed where it was.
  await dragTo(12, 9);
  await expect(confirm).toBeDisabled();
  await expect.poll(() => pictureOf(page)).toBe(before);
  await dragTo(9, 12);

  await confirm.tap();
  await expect(confirm).toHaveCount(0);
  await expectMapFree(page);
  // Selecting it shows how far it has risen.
  const place = onScreen(page, true, 12, 33);
  await page.touchscreen.tap(place.x, place.y);
  const progress = page.locator('app-notification-area progress');
  await expect(progress).toBeVisible();
  const first = await progress.evaluate((el) => (el as HTMLProgressElement).value);
  await expect
    .poll(() => progress.evaluate((el) => (el as HTMLProgressElement).value))
    .toBeGreaterThan(first);
  await expect(page.getByTestId('site-cancel')).toBeVisible();
  // It is finished in the end, and there is nothing to show or cancel any more.
  await expect(progress).toHaveCount(0, { timeout: 20_000 });
});

test('a fuel plant is placed with a mouse, and a right click cancels (AC-BLD-002.4)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no mouse');
  await deploy(page, false);
  const fuelPlant = page.getByTestId('build-fuelPlant');
  await expect(fuelPlant).toBeEnabled();
  await fuelPlant.click();
  // Right of the menu, which comes back after cancelling.
  const place = onScreen(page, false, 13, 33);
  await page.mouse.move(place.x, place.y);
  const cancel = page.getByTestId('build-cancel');
  await expect(cancel).toBeVisible();
  await expect(page.getByTestId('build-confirm')).toHaveCount(0);
  await page.mouse.click(place.x, place.y, { button: 'right' });
  await expect(cancel).toHaveCount(0);

  // Longer than the menu ignores the second click of a double click.
  await page.waitForTimeout(500);
  await fuelPlant.click();
  await page.mouse.move(place.x, place.y);
  await page.mouse.click(place.x, place.y);
  await expect(cancel).toHaveCount(0);
  await expectMapFree(page);
  await page.waitForTimeout(400);
  await page.mouse.click(place.x, place.y);
  await expect(page.getByTestId('site-cancel')).toBeVisible();
});

test('a left click on empty ground clears a selected camp centre and closes its menu (AC-CTL-001.6)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A tap on the ground by touch clears it too, but a phone has no mouse');
  await deploy(page, false);
  await expect(page.getByTestId('action-clear')).toBeEnabled();
  const ground = onScreen(page, false, 14, 38);
  await page.mouse.click(ground.x, ground.y);
  await expect(page.getByTestId('action-clear')).toHaveCount(0);
  await expect(page.locator('app-construction-menu section')).toHaveCount(0);
});

test('the whole list can be reached on the smallest phone, in both orientations (AC-APP-003.2)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  for (const size of [
    { width: 360, height: 640 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(size);
    await startMission(page, 'buildings');
    const at = await goHome(page);
    await press(page, true, at(2.5, 2.5));
    const list = page.locator('app-construction-menu section');
    await expect(list).toBeVisible();
    await slidIn(page);

    // Inside the screen, and above the action bar.
    const box = await boxOf(list);
    const actions = await boxOf(page.getByTestId('action-clear'));
    expect(box.y + box.height).toBeLessThanOrEqual(actions.y);

    // A finger scrolls it to the last building.
    const last = page.getByTestId('build-wall');
    const finger = { x: box.x + box.width / 2, y: box.y + box.height - 20 };
    await expect(async () => {
      await drag(page, finger, { x: finger.x, y: box.y + 20 }, 0, 100);
      const button = await boxOf(last);
      expect(button.y + button.height).toBeLessThanOrEqual(box.y + box.height);
    }).toPass();
  }
});

test('a small space separates the groups of buildings (AC-BLD-002.15)', async ({
  page,
  isMobile,
}) => {
  await startMission(page, 'buildings');
  const at = await goHome(page);
  await press(page, isMobile, at(2.5, 2.5));
  const list = page.locator('app-construction-menu section');
  await expect(list).toBeVisible();
  /** The space above each building but the first. */
  const gaps = await list.locator('.option').evaluateAll((buttons) => {
    let above: number | undefined;
    return buttons.flatMap((button) => {
      const { top, bottom } = button.getBoundingClientRect();
      const gap = above === undefined ? undefined : Math.round(top - above);
      above = bottom;
      const type = button.getAttribute('data-testid')?.replace('build-', '');
      return gap === undefined ? [] : [{ type, gap }];
    });
  });
  const usual = Math.min(...gaps.map(({ gap }) => gap));
  const larger = gaps.filter(({ gap }) => gap > usual);
  expect(larger).toEqual([
    { type: 'barracks', gap: usual + 12 },
    { type: 'radar', gap: usual + 12 },
  ]);
});

test('a double tap on cancel does not choose from the menu that comes back (D-22.6)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs a touchscreen');
  // On a low screen the menu reaches down over the buttons.
  await page.setViewportSize({ width: 640, height: 360 });
  await startMission(page, 'buildings');
  const at = await goHome(page);
  await press(page, true, at(2.5, 2.5));
  await page.getByTestId('build-fuelPlant').tap();
  const cancel = page.getByTestId('build-cancel');
  const box = await boxOf(cancel);
  const finger = { x: box.x + box.width / 2, y: box.y + 10 };
  await page.touchscreen.tap(finger.x, finger.y);
  await page.touchscreen.tap(finger.x, finger.y);
  await expect(page.locator('app-construction-menu section')).toBeVisible();
  // Long enough for the interface to show what a second tap would have chosen.
  await page.waitForTimeout(300);
  await expect(cancel).toHaveCount(0);
});

test('the ground where a building can go is tinted while it is placed (AC-BLD-002.13)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Placing by touch is tried on a phone above');
  await deploy(page, false);
  /** The colour in the middle of a tile, once any change made before has been drawn. */
  const colourAt = (column: number, row: number) =>
    missionCanvas(page).evaluate(
      async (el, { x, y }) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const canvas = el as HTMLCanvasElement;
        const ratio = canvas.width / canvas.clientWidth;
        const copy = document.createElement('canvas');
        copy.width = copy.height = 1;
        const context = copy.getContext('2d');
        if (!context) throw new Error('no context');
        context.drawImage(canvas, x * ratio, y * ratio, 1, 1, 0, 0, 1, 1);
        return context.getImageData(0, 0, 1, 1).data.join();
      },
      onScreen(page, false, column, row),
    );
  // The camp centre covers 7..9 × 31..33, so its area ends at column 17.
  const inside = () => colourAt(14.5, 33.5);
  const outside = () => colourAt(19.5, 33.5);
  const before = { inside: await inside(), outside: await outside() };

  const fuelPlant = page.getByTestId('build-fuelPlant');
  const place = onScreen(page, false, 13, 38);
  await fuelPlant.click();
  await page.mouse.move(place.x, place.y);
  await expect.poll(inside).not.toBe(before.inside);
  expect(await outside()).toBe(before.outside);
  await page.keyboard.press('Escape');
  await expect.poll(inside).toBe(before.inside);

  // The menu that came back ignores the mouse for 0.4 seconds (D-22.6).
  await page.waitForTimeout(500);
  await fuelPlant.click();
  await page.mouse.move(place.x, place.y);
  await expect.poll(inside).not.toBe(before.inside);
  await page.mouse.click(place.x, place.y);
  await expectMapFree(page);
  await expect.poll(inside).toBe(before.inside);
});

test('the menu is disabled with the reason while a building rises, and works again after (AC-BLD-002.11)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Placing by touch is tried on a phone below');
  // It waits for two buildings to rise, and the mission runs behind on a slow machine.
  test.slow();
  await deploy(page, false);
  const fuelPlant = page.getByTestId('build-fuelPlant');
  await fuelPlant.click();
  const place = onScreen(page, false, 13, 33);
  await page.mouse.move(place.x, place.y);
  await page.mouse.click(place.x, place.y);
  await expectMapFree(page);
  await press(page, false, onScreen(page, false, 8.5, 32.5));

  const row = page.locator('app-construction-menu .constructing');
  await expect(row).toHaveText('Fuel plant ×');
  for (const button of await page.locator('app-construction-menu .option').all()) {
    await expect(button).toBeDisabled();
  }
  await expect(page.getByTestId('build-barracks')).toContainText('Needs fuel plant first');
  await expect(fuelPlant).toContainText('substrate');

  await expect(fuelPlant).toBeEnabled({ timeout: 90_000 });
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('build-barracks')).toBeEnabled();
});

test('the whole list can still be reached on the smallest phone while a building rises (AC-APP-003.2, AC-BLD-002.11)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await page.setViewportSize({ width: 360, height: 640 });
  await deploy(page, true);
  await page.getByTestId('build-fuelPlant').tap();
  const confirm = page.getByTestId('build-confirm');
  await drag(page, onScreen(page, true, 9, 33), onScreen(page, true, 12, 33), 0, 200);
  await expect(confirm).toBeEnabled();
  await confirm.tap();
  await expectMapFree(page);
  await press(page, true, onScreen(page, true, 8.5, 32.5));

  const list = page.locator('app-construction-menu section');
  await expect(list).toBeVisible();
  await expect(list.locator('.constructing')).toHaveText('Fuel plant ×');
  const last = page.getByTestId('build-wall');
  await expect(last).toBeDisabled();
  await slidIn(page);
  const box = await boxOf(list);
  const actions = await boxOf(page.getByTestId('action-clear'));
  expect(box.y + box.height).toBeLessThanOrEqual(actions.y);
  // A finger scrolls it to the last building.
  const finger = { x: box.x + box.width / 2, y: box.y + box.height - 20 };
  await expect(async () => {
    await drag(page, finger, { x: finger.x, y: box.y + 20 }, 0, 100);
    const button = await boxOf(last);
    expect(button.y + button.height).toBeLessThanOrEqual(box.y + box.height);
  }).toPass();
});

test('the row of what is constructed stays in view on a phone held sideways (AC-BLD-002.14)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await page.setViewportSize({ width: 640, height: 360 });
  await deploy(page, true);
  await page.getByTestId('build-fuelPlant').tap();
  const confirm = page.getByTestId('build-confirm');
  await drag(page, onScreen(page, true, 9, 33), onScreen(page, true, 12, 33), 0, 200);
  await expect(confirm).toBeEnabled();
  await confirm.tap();
  await expectMapFree(page);
  await press(page, true, onScreen(page, true, 8.5, 32.5));

  const list = page.locator('app-construction-menu section');
  await expect(list).toBeVisible();
  await slidIn(page);
  const cancel = page.getByTestId('constructing-cancel');
  /** Whether the whole row is inside the menu, with nothing over it. */
  const inView = async () => {
    const [menu, row] = [await boxOf(list), await boxOf(cancel)];
    expect(row.height).toBeGreaterThanOrEqual(44);
    expect(row.y).toBeGreaterThanOrEqual(menu.y);
    expect(row.y + row.height).toBeLessThanOrEqual(menu.y + menu.height);
    const onTop = await cancel.evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    });
    expect(onTop).toBe(true);
  };
  // The list is longer than the menu, so it has to scroll.
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await inView();
  const box = await boxOf(list);
  const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await drag(page, finger, { x: finger.x, y: box.y + 10 }, 0, 100);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await inView();

  // Pressing it cancels, and the buildings can be chosen again.
  await cancel.tap();
  await expect(cancel).toHaveCount(0);
  await expect(page.getByTestId('build-fuelPlant')).toBeEnabled();
});

/** Opens the walls scenario, and the menu once its first line has risen. Says where places are. */
async function openWalls(page: Page, isMobile: boolean) {
  await startMission(page, 'walls');
  await page.getByTestId('action-home').click();
  // The camp centre covers 6..8 × 2..4 of a map of 18 × 51.
  const at = await screenPlaces(page, { width: 18, height: 51 }, { x: 7.5, y: 3.5 });
  await press(page, isMobile, at(7.5, 3.5));
  await expect(page.getByTestId('build-wall')).toBeEnabled({ timeout: 60_000 });
  const substrate = async () =>
    Number((await page.getByTestId('resource-substrate').innerText()).replace(/\D/g, ''));
  return { at, substrate };
}

test('a line of walls is drawn across a rock on a phone and confirmed (AC-BLD-006.2)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  test.slow();
  const { at, substrate } = await openWalls(page, true);
  const before = await substrate();
  await page.getByTestId('build-wall').tap();

  // A tap says where the first wall goes, and a drag from there draws the line. The rock is at
  // (9, 11).
  const first = at(7.5, 11.5);
  await page.touchscreen.tap(first.x, first.y);
  const confirm = page.getByTestId('build-confirm');
  await expect(confirm).toContainText('1 wall');
  await drag(page, first, at(11.5, 11.5), 0, 200);
  await expect(confirm).toContainText('4 walls');
  await expect(confirm).toContainText('80 substrate');
  const { width } = viewportOf(page);
  for (const button of [confirm, page.getByTestId('build-cancel')]) {
    const box = await boxOf(button);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }

  await confirm.tap();
  await expect(confirm).toHaveCount(0);
  await expectMapFree(page);
  await expect.poll(substrate).toBe(before - 80);
  // The walls on both sides of the rock are there, whether they have risen yet or not.
  for (const x of [8.5, 10.5]) {
    const wall = at(x, 11.5);
    await page.touchscreen.tap(wall.x, wall.y);
    await page.getByTestId('action-clear').tap();
    await expect(page.getByTestId('action-clear')).toHaveCount(0);
  }
  // The last one is still unfinished.
  const last = at(11.5, 11.5);
  await page.touchscreen.tap(last.x, last.y);
  await expect(page.getByTestId('site-cancel')).toBeVisible();
});

test('a line of walls is drawn and placed with a mouse (AC-BLD-006.2)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no mouse');
  test.slow();
  const { at, substrate } = await openWalls(page, false);
  const before = await substrate();
  await page.getByTestId('build-wall').click();
  const [from, to] = [at(7.5, 11.5), at(11.5, 11.5)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  const placing = page.locator('app-construction-menu .placing');
  await expect(placing).toContainText('4 walls');
  await expect(placing).toContainText('80 substrate');
  await page.mouse.up();
  await expectMapFree(page);
  await expect.poll(substrate).toBe(before - 80);
});
