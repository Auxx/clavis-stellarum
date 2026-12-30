import { expect, type Locator, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  PHONE_SIZES,
  pictureOf,
  postNotices,
  setDebugSections,
  slidIn,
  startMission,
  viewportOf,
} from './helpers';

/** Where blue starts on the map of the radar scenario, which is 104 × 56 tiles. */
const MOBILE_CAMP = { x: 12.5 / 104, y: 28.5 / 56 };

const minimap = (page: Page) => page.locator('app-minimap');
const mapButton = (page: Page) => page.getByTestId('action-map');

/** Opens the scenario with a radar, with its minimap open. */
async function openMinimap(page: Page, isMobile: boolean, { debug = false } = {}) {
  await startMission(page, 'radar', { debug });
  if (isMobile) await mapButton(page).tap();
  await expect(minimap(page)).toBeVisible();
  await slidIn(page);
}

/** A place on the minimap, given as a share of its size. */
async function placeOn(page: Page, share: { x: number; y: number }) {
  const { x, y, width, height } = await boxOf(minimap(page));
  return { x: x + share.x * width, y: y + share.y * height };
}

/** Presses the mobile camp of the scenario, which selects it. */
async function selectMobileCamp(page: Page, isMobile: boolean) {
  const place = await placeOn(page, MOBILE_CAMP);
  if (isMobile) await page.touchscreen.tap(place.x, place.y);
  else await page.mouse.click(place.x, place.y);
  await expect(page.getByTestId('action-clear')).toHaveCount(0);
  // Where the view shows it now, which a press on the map there tells.
  const { width, height } = viewportOf(page);
  const bar = (await page.locator('.right-side').boundingBox())?.y ?? 0;
  const upper = isMobile ? (await boxOf(page.locator('.minimap'))).y : height;
  const middle = isMobile ? (bar + upper) / 2 : height / 2;
  // The view stops at the edge of the map, which is 12.5 tiles from the mobile camp.
  const x = Math.min(width / 2, 12.5 * (isMobile ? 40 : 44));
  if (isMobile) await page.touchscreen.tap(x, middle);
  else await page.mouse.click(x, middle);
  await expect(page.getByTestId('deploy-start')).toBeVisible();
}

/** Whether two parts of the interface don't touch. */
async function expectApart(first: Locator, second: Locator) {
  const [a, b] = [await boxOf(first), await boxOf(second)];
  const apart =
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
  expect(apart, JSON.stringify({ a, b })).toBe(true);
}

/** The parts of the interface that show, each inside the screen and clear of the minimap. */
async function expectClear(page: Page, testIds: readonly string[]) {
  const { width, height } = viewportOf(page);
  const box = page.locator('.minimap');
  for (const testId of testIds) {
    const part = page.getByTestId(testId);
    await expect(part).toBeVisible();
    const { x, y, width: wide, height: high } = await boxOf(part);
    expect(x, testId).toBeGreaterThanOrEqual(0);
    expect(y, testId).toBeGreaterThanOrEqual(0);
    expect(x + wide, testId).toBeLessThanOrEqual(width);
    expect(y + high, testId).toBeLessThanOrEqual(height);
    await expectApart(part, box);
  }
}

const NOTICE = { urgency: 'alert', text: 'Main tank under attack', place: { x: 5, y: 5 } } as const;

for (const { width, height } of PHONE_SIZES) {
  test(`the open minimap leaves the rest free at ${width} × ${height} (AC-RAD-003.2)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await startMission(page, 'radar');
    await expect(minimap(page)).toHaveCount(0);
    await mapButton(page).tap();
    await slidIn(page);
    const box = await boxOf(minimap(page));
    expect(box.width / box.height).toBeCloseTo(104 / 56, 1);
    if (width < height) expect(box.width).toBeGreaterThan(width - 16);
    // Some of the battle is left above it.
    expect(box.y).toBeGreaterThan(44 + 100);
    for (const hidden of ['pause-toggle', 'action-home', 'action-box']) {
      await expect(page.getByTestId(hidden)).toBeHidden();
    }

    await selectMobileCamp(page, true);
    await postNotices(page, NOTICE, NOTICE, NOTICE, NOTICE);
    const unitActions = ['deploy-start', 'action-stop', 'action-clear'];
    await expectClear(page, ['action-map', 'notifications', ...unitActions]);
    for (const testId of unitActions) {
      await expectApart(page.getByTestId(testId), page.getByTestId('notifications'));
      await expectApart(page.getByTestId(testId), mapButton(page));
    }
    await page.getByTestId('deploy-start').tap();
    await expectClear(page, ['deploy-confirm', 'deploy-cancel']);
    await page.getByTestId('deploy-cancel').tap();

    // Paused, only "Continue" comes to it.
    await page.keyboard.press('Space');
    await expect(page.getByTestId('pause-toggle')).toHaveText('Continue');
    await expectClear(page, ['pause-toggle', 'action-map']);
    await expect(page.locator('app-pause-menu .panel')).toBeHidden();
    // Nor are the past messages there, so they don't hide the notifications. Only a story mission
    // has a button for them, so this goes through Angular's tools for debugging.
    await page.evaluate(() => {
      const { ng } = window as unknown as {
        ng: { getComponent(el: Element | null): { viewing: { set(on: boolean): void } } };
      };
      ng.getComponent(document.querySelector('app-pause-menu')).viewing.set(true);
    });
    await expect(page.locator('app-pause-menu.viewing')).toHaveCount(1);
    await expect(page.getByTestId('notifications')).toBeVisible();
    await mapButton(page).tap();
    await expect(page.locator('app-pause-menu .panel')).toBeVisible();
    await expect(page.getByTestId('action-home')).toBeVisible();
  });

  test(`a menu and the minimap make way for each other at ${width} × ${height} (AC-RAD-003.2)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await openMinimap(page, true);
    // The middle of the finished camp centre.
    const place = await placeOn(page, { x: 15.5 / 104, y: 33.5 / 56 });
    await page.touchscreen.tap(place.x, place.y);
    const bar = (await page.locator('.right-side').boundingBox())?.y ?? 0;
    const upper = (await boxOf(page.locator('.minimap'))).y;
    await page.touchscreen.tap(Math.min(width / 2, 15.5 * 40), (bar + upper) / 2);
    const menu = page.locator('app-construction-menu section');
    await expect(menu).toBeVisible();
    await expect(minimap(page)).toHaveCount(0);
    await slidIn(page);
    await expectApart(menu, page.getByTestId('pause-toggle'));
    await expectApart(menu, mapButton(page));

    await mapButton(page).tap();
    await expect(minimap(page)).toBeVisible();
    await expect(menu).toHaveCount(0);
  });
}

for (const { width, height } of PHONE_SIZES) {
  test(`the minimap of a map taller than wide can be read at ${width} × ${height} (AC-RAD-003.2)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await startMission(page, 'shinseiCity');
    await mapButton(page).tap();
    await slidIn(page);
    const box = await boxOf(minimap(page));
    expect(box.width / box.height).toBeCloseTo(88 / 128, 1);
    // 1.4 pixels for a tile were too few.
    expect(box.width / 88).toBeGreaterThan(1.7);
    // Two tiles of the battle at least are left above it.
    expect(box.y).toBeGreaterThan(44 + 80);

    // The scout vehicle, which the view goes to.
    const scout = await placeOn(page, { x: 44.5 / 88, y: 111.5 / 128 });
    await page.touchscreen.tap(scout.x, scout.y);
    const bar = (await page.locator('.right-side').boundingBox())?.y ?? 0;
    const upper = (await boxOf(page.locator('.minimap'))).y;
    await page.touchscreen.tap(width / 2, (bar + upper) / 2);
    await postNotices(page, NOTICE, NOTICE, NOTICE, NOTICE);
    await expectClear(page, ['action-map', 'notifications', 'action-stop', 'action-clear']);
    await expectApart(page.getByTestId('action-stop'), page.getByTestId('notifications'));
  });
}

for (const size of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 800, height: 620 },
]) {
  test(`on a desktop the minimap is in the corner from the start at ${size.width} × ${size.height} (AC-RAD-003.3)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Phones open it when they need it');
    await page.setViewportSize(size);
    await openMinimap(page, false);
    const box = await boxOf(page.locator('.minimap'));
    expect(box.x + box.width).toBeGreaterThan(size.width - 16);
    expect(box.y + box.height).toBeGreaterThan(size.height - 16);
    await selectMobileCamp(page, false);
    await postNotices(page, NOTICE, NOTICE, NOTICE, NOTICE);
    const others = ['pause-toggle', 'action-home', 'action-map', 'notifications'];
    await expectClear(page, [...others, 'deploy-start', 'action-stop', 'action-clear']);
    await expectApart(page.getByTestId('deploy-start'), mapButton(page));
    await page.getByTestId('pause-toggle').click();
    await expectApart(page.locator('app-pause-menu .panel'), page.locator('.minimap'));

    await mapButton(page).click();
    await expect(minimap(page)).toHaveCount(0);
    await expect(mapButton(page)).toHaveText('Map');
  });
}

test('a drag on the minimap moves the view, also beyond its edge, and nothing else (AC-RAD-003.4)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile && browserName !== 'chromium', 'Needs touch input through CDP');
  await openMinimap(page, isMobile, { debug: true });
  // Or what isn't discovered looks the same everywhere.
  const activate = (testId: string) =>
    isMobile ? page.getByTestId(testId).tap() : page.getByTestId(testId).click();
  await activate('debug-section-view');
  await activate('debug-hide-fog');
  await setDebugSections(page, false);
  await selectMobileCamp(page, isMobile);
  // Paused, nothing but the view changes the picture.
  await page.keyboard.press('Space');
  const start = await placeOn(page, MOBILE_CAMP);
  const middle = await placeOn(page, { x: 0.5, y: 0.5 });
  const { width } = viewportOf(page);
  const beyond = { x: width - 1, y: (await boxOf(page.locator('.minimap'))).y - 30 };
  const before = await pictureOf(page);
  if (isMobile) {
    await drag(page, start, middle);
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(middle.x, middle.y, { steps: 4 });
  }
  const moved = await pictureOf(page);
  expect(moved === before).toBe(false);
  if (isMobile) {
    await drag(page, middle, beyond);
  } else {
    await page.mouse.move(beyond.x, beyond.y, { steps: 4 });
    await page.mouse.up();
  }
  expect((await pictureOf(page)) === moved).toBe(false);
  // The mobile camp is still what is selected.
  await expect(page.getByTestId('deploy-start')).toBeVisible();
  await expect(minimap(page)).toBeVisible();
});

test('the arrow keys and M work with the focus on the minimap (AC-RAD-003.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openMinimap(page, false);
  await page.keyboard.press('Space');
  await minimap(page).focus();
  const before = await pictureOf(page);
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await pictureOf(page)) === before).toBe(false);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('m');
  await expect(minimap(page)).toHaveCount(0);
  await expect(mapButton(page)).toBeFocused();
  await page.keyboard.press('m');
  await expect(minimap(page)).toBeVisible();
});
