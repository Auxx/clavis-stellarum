import { expect, type Page, test } from '@playwright/test';
import { writeSave } from '../src/app/campaign/save';
import {
  AFTER_MISSION_3,
  boxOf,
  missionCanvas,
  openHub,
  openPlayTests,
  PHONE_SIZES,
  pictureOf,
  readToTheEnd,
  saveFile,
  startCampaign,
  startMission,
} from './helpers';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const close = (page: Page) => page.getByTestId('choice-confirm');

/** Opens the screen that the settings are opened from, and says which button does it. */
const PLACES = {
  'the start screen': async (page: Page) => {
    await page.goto('/');
    return 'settings';
  },
  'the hub': async (page: Page) => {
    await openHub(page);
    return 'hub-settings';
  },
  'the pause menu': async (page: Page) => {
    await startMission(page);
    await page.getByTestId('pause-toggle').click();
    return 'pause-settings';
  },
};

for (const [place, open] of Object.entries(PLACES)) {
  test(`the settings open from ${place} and close to it (AC-SET-001.1)`, async ({ page }) => {
    const button = page.getByTestId(await open(page));
    await button.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await button.click();
    await close(page).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(button).toBeVisible();
    await expect(button).toBeFocused();
  });
}

test('a mission stays paused behind the settings, whatever is pressed (AC-SET-001.2)', async ({
  page,
}) => {
  await startMission(page);
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('pause-settings').click();
  await expect(dialog(page)).toBeVisible();
  const before = await pictureOf(page);
  for (const key of ['Space', 'KeyD', 'ArrowDown']) await page.keyboard.press(key, { delay: 100 });
  await page.mouse.move(5, 300);
  await page.mouse.wheel(0, 300);
  await page.mouse.click(5, 300);
  await page.waitForTimeout(300);
  expect(await pictureOf(page)).toBe(before);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('pause-toggle')).toHaveText('Continue');
});

test('opening the settings makes no network requests once the page is loaded (AC-APP-001.2)', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByTestId('settings').click();
  await expect(dialog(page)).toBeVisible();
  expect(requests).toEqual([]);
});

test('the checkbox switches full screen, which lasts into a mission (AC-SET-003.1, 003.2)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Others have no full screen without a window');
  await openPlayTests(page);
  await page.getByTestId('play-back').click();
  const isFull = () => page.evaluate(() => document.fullscreenElement !== null);
  const box = page.getByRole('checkbox', { name: 'Full screen' });
  await page.getByTestId('settings').click();
  await expect(box).not.toBeChecked();
  // Not check(), which wants it checked at once, before the browser has done it.
  await box.click();
  await expect(box).toBeChecked();
  expect(await isFull()).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(box).not.toBeChecked();
  await box.press('Space');
  await expect(box).toBeChecked();
  await close(page).click();
  await page.getByTestId('practice-battle').click();
  await page.getByTestId('play-test-mission').click();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await isFull()).toBe(true);
});

test('the volumes and "Mute all" are kept in the browser (AC-SET-002.4)', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Game sounds' });
  const mute = page.getByRole('button', { name: 'Mute all' });
  await page.goto('/');
  await page.getByTestId('settings').click();
  await slider.fill('35');
  // By keyboard too, one step of 5.
  await page.getByRole('slider', { name: 'Interface sounds' }).press('ArrowLeft');
  await mute.click();
  await close(page).click();
  // A new campaign doesn't change them.
  await startCampaign(page);
  await page.reload();
  await page.getByTestId('settings').click();
  await expect(slider).toHaveValue('35');
  await expect(slider).toHaveAttribute('aria-valuetext', '35%');
  await expect(page.getByRole('slider', { name: 'Interface sounds' })).toHaveValue('65');
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
});

test('the arrow keys move a slider in the settings of a mission (AC-SET-001.4)', async ({
  page,
}) => {
  await startMission(page);
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('pause-settings').click();
  const slider = page.getByRole('slider', { name: 'Notifications' });
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('85');
});

test('the sample of the game sounds plays although the mission is paused (AC-SET-002.2, AC-SND-003.5)', async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    const seen = { started: 0 };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...when) {
      seen.started++;
      start.apply(this, when);
    };
    Object.assign(window, { seenSounds: seen });
  });
  const started = () =>
    page.evaluate(
      () => (window as unknown as { seenSounds: { started: number } }).seenSounds.started,
    );
  await startMission(page);
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('pause-settings').click();
  const before = await started();
  const slider = page.getByRole('slider', { name: 'Game sounds' });
  // Without a sound card, as in CI, Firefox never says that sound runs, so nothing plays.
  const least = browserName === 'firefox' ? 0 : 1;
  // Again and again, because the sounds may still be loading.
  await expect
    .poll(async () => {
      await slider.press('ArrowLeft');
      return (await started()) - before;
    })
    .toBeGreaterThanOrEqual(least);
});

test('the version can be selected (AC-SET-004.4)', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('settings').click();
  const version = page.getByTestId('version');
  await expect(version).toHaveText(/^\s*Version \d+\.\d+\.\d+ \(development\)\s*$/);
  await version.click({ clickCount: 3 });
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toMatch(/^Version /);
});

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`everything in the settings, and the way to them, is on the screen at ${size.width} × ${size.height} (AC-SET-001.4)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const isOnScreen = async (testId: string) => {
      const box = await boxOf(page.getByTestId(testId));
      // Firefox gives 43.99999 for 44 pixels, once something has scrolled.
      expect(box.height).toBeGreaterThan((testId === 'version' ? 20 : 44) - 0.01);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    };
    /** The sections scroll where the screen is too low for all of them. */
    const isOnScreenAfterScrolling = async (testId: string) => {
      await page.getByTestId(testId).scrollIntoViewIfNeeded();
      await isOnScreen(testId);
    };
    await openHub(page, { ...AFTER_MISSION_3, research: ['strongerWalls'] });
    for (const id of ['hub-settings', 'hub-leave']) await isOnScreen(id);
    await page.getByTestId('hub-settings').click();
    for (const id of ['save-export', 'save-import']) await isOnScreenAfterScrolling(id);
    await page
      .getByTestId('import-file')
      .setInputFiles(saveFile(JSON.stringify(writeSave(AFTER_MISSION_3))));
    for (const id of ['import-cancel', 'import-confirm']) await isOnScreenAfterScrolling(id);
    await page.getByTestId('import-cancel').click();
    await close(page).click();
    await page.getByTestId('hub-leave').click();
    await page.getByTestId('new-campaign').click();
    await page.getByTestId('new-confirm').click();
    await readToTheEnd(page);
    await page.getByTestId('goal-start').click();
    await page.getByTestId('pause-toggle').click();
    const ids = ['continue', 'messages', 'settings', 'restart', 'leave'];
    for (const id of ids) await isOnScreen(`pause-${id}`);
    await page.getByTestId('pause-settings').click();
    await isOnScreen('choice-confirm');
    await isOnScreenAfterScrolling('save-export');
    const groups = ['game', 'interface', 'notifications'];
    for (const id of [...groups.map((group) => `volume-${group}`), 'mute-all', 'version']) {
      await isOnScreenAfterScrolling(id);
    }
  });
}

test('the goals of the pause menu fit beside an open menu on a low phone (AC-APP-003.2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/');
  await startCampaign(page);
  await page.getByTestId('goal-start').click();
  await page.getByTestId('pause-toggle').click();
  const goals = page.locator('app-pause-menu ul');
  // Mission 1 has no menu to open.
  await page.locator('app-pause-menu').evaluate((menu) => menu.classList.add('beside-panel'));
  await expect(goals).toBeVisible();
  const [needed, shown] = await goals.evaluate((ul) => [ul.scrollWidth, ul.clientWidth]);
  expect(needed).toBeLessThanOrEqual(shown ?? 0);
});

test('a lower resolution counts at once in a paused mission, and is remembered (REQ-SET-005)', async ({
  page,
}) => {
  await startMission(page);
  const ratio = () =>
    missionCanvas(page).evaluate((el) =>
      Number(((el as HTMLCanvasElement).width / el.clientWidth).toFixed(1)),
    );
  const sharp = await page.evaluate(() => devicePixelRatio);
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('pause-settings').click();
  await expect(dialog(page)).toBeVisible();
  const box = page.getByTestId('low-resolution');
  if (sharp <= 2) {
    await expect(box).toHaveCount(0);
    return;
  }
  await expect(box).not.toBeChecked();
  expect(await ratio()).toBeCloseTo(sharp, 0);
  await box.check();
  await expect.poll(ratio).toBe(2);
  await startMission(page);
  await expect.poll(ratio).toBe(2);
});
