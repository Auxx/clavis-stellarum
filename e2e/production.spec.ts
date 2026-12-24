import { expect, test, type Page } from '@playwright/test';
import { boxOf, drag, emptyQueue, postNotices, viewportOf } from './helpers';

/**
 * Where a place on the buildings scenario's map is on a phone's screen. The map is 20 tiles
 * wide, so the camera stands against its left edge, and it is shorter than the screen, so
 * it is centred. Both at the zoom of 40 pixels to a tile that a phone starts with.
 */
function onScreen(page: Page, x: number, y: number) {
  const { height } = viewportOf(page);
  // On a screen higher than the map, it is in the middle of what the top bar leaves.
  const bar = 44;
  const lower = height - bar >= 21 * 40 ? bar / 2 : 0;
  return { x: x * 40, y: height / 2 + lower + (y - 10.5) * 40 };
}

/** What is on the canvas in a square round a place on the screen, as a string. */
const squareAt = (page: Page, place: { x: number; y: number }) =>
  page.locator('canvas').evaluate(async (el, { x, y }) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const canvas = el as HTMLCanvasElement;
    const ratio = canvas.width / canvas.clientWidth;
    const half = Math.round(8 * ratio);
    const data = canvas
      .getContext('2d')
      ?.getImageData(
        Math.round(x * ratio) - half,
        Math.round(y * ratio) - half,
        2 * half,
        2 * half,
      );
    return data ? data.data.join(',') : '';
  }, place);

test('a barracks built by hand makes a squad that walks to a gathering point set by hand (AC-BLD-003.1 to 003.5)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs a phone');
  test.setTimeout(120_000);
  await page.goto('/?scenario=buildings');
  await page.getByRole('button', { name: 'Start test mission' }).click();
  await expect(page.locator('canvas')).toBeVisible();

  // Built by hand on 3..4 x 8..9, between the water pump and the barracks that are there.
  // The finished camp centre of blue stands on 1..3 x 1..3.
  const centre = onScreen(page, 2.5, 2.5);
  await page.touchscreen.tap(centre.x, centre.y);
  await page.getByTestId('build-barracks').tap();
  const barracks = onScreen(page, 4, 9);
  const confirm = page.getByTestId('build-confirm');
  await expect(confirm).toBeVisible();
  const { width, height } = viewportOf(page);
  await drag(page, { x: width / 2, y: height / 2 }, barracks, 0, 200);
  await expect(confirm).toBeEnabled();
  await confirm.tap();
  await expect(confirm).toHaveCount(0);
  // Placing closed the menu, so the barracks can be tapped at once (AC-BLD-002.12).
  await expect(page.getByTestId('build-barracks')).toHaveCount(0);
  await page.touchscreen.tap(barracks.x, barracks.y);
  await expect(page.locator('app-notification-area progress')).toBeVisible();

  // Once it has risen, it can make units.
  const rifle = page.getByTestId('make-rifleInfantry');
  await expect(rifle).toBeVisible({ timeout: 40_000 });
  await expect(rifle).toContainText('40 water');
  await expect(page.getByTestId('make-mainTank')).toHaveCount(0);
  for (const button of await page.locator('app-production-panel button').all()) {
    const box = await boxOf(button);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewportOf(page).width);
  }

  // Queued, and it shows how far the first one has come.
  await rifle.tap();
  const progress = page.locator('app-production-panel progress');
  await expect(progress).toBeVisible();
  await expect(page.getByTestId('queued-0')).toContainText('Rifle infantry');
  await expect
    .poll(() => progress.evaluate((el) => (el as HTMLProgressElement).value))
    .toBeGreaterThan(0);

  // As wide as the menu, a bit lower than other buttons (D-35.11), and the background fills up.
  const first = await boxOf(page.getByTestId('queued-0'));
  expect(first.width).toBe((await boxOf(rifle)).width);
  expect(first.height).toBe(36);
  expect(await boxOf(progress)).toEqual(first);

  // A second one, which is taken out again.
  await page.getByTestId('make-rocketInfantry').tap();
  await expect(page.getByTestId('queued-1')).toBeVisible();
  await page.getByTestId('queued-1').tap();
  await expect(page.getByTestId('queued-1')).toHaveCount(0);

  // The gathering point is away from where units leave by themselves.
  const point = onScreen(page, 9.5, 10.5);
  const start = page.getByTestId('rally-start');
  await start.tap();
  await expect(start).toHaveAttribute('aria-pressed', 'true');
  await page.touchscreen.tap(point.x, point.y);
  await expect(start).toHaveAttribute('aria-pressed', 'false');
  // With nothing selected the flag is gone, and so is the unit that will stand there.
  await page.getByTestId('action-clear').tap();
  await expect(rifle).toHaveCount(0);
  const empty = await squareAt(page, point);
  await expect.poll(() => squareAt(page, point), { timeout: 40_000 }).not.toBe(empty);
});

test('the panel with a full queue fits a small phone, clear of alerts (AC-APP-003.2, 003.4)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The smallest screen is a phone');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/?scenario=buildings');
  await page.getByRole('button', { name: 'Start test mission' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  // The finished barracks of blue stands on 5..6 x 8..9.
  const barracks = onScreen(page, 6, 9);
  await page.touchscreen.tap(barracks.x, barracks.y);
  await emptyQueue(page);
  // The queue grows without moving the button that fills it.
  const rifle = page.getByTestId('make-rifleInfantry');
  const before = await boxOf(rifle);
  for (let i = 0; i < 5; i++) await rifle.tap();
  await expect(page.getByTestId('queued-4')).toBeVisible();
  expect((await boxOf(rifle)).y).toBe(before.y);

  // While the panel is open, only the icon of the notifications shows.
  await postNotices(page, { urgency: 'alert', text: 'Substrate refinery under attack' });
  const section = page.locator('app-production-panel section');
  for (const size of [
    { width: 360, height: 640 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(size);
    const panel = await boxOf(section);
    expect(panel.y).toBeGreaterThanOrEqual(0);
    const point = await boxOf(page.getByTestId('rally-start'));
    expect(point.y).toBeGreaterThanOrEqual(panel.y);
    expect(point.y + point.height).toBeLessThanOrEqual(panel.y + panel.height);
    const alert = await boxOf(page.getByTestId('notifications-expand'));
    expect(alert.x, JSON.stringify({ alert, panel })).toBeGreaterThanOrEqual(panel.x + panel.width);
    expect(alert.x + alert.width).toBeLessThanOrEqual(size.width);
  }
});
