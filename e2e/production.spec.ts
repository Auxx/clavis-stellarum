import { expect, test, type Page } from '@playwright/test';
import {
  boxOf,
  drag,
  emptyQueue,
  postNotices,
  press,
  screenPlaces,
  setDebugSections,
  startMission,
  viewportOf,
} from './helpers';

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
  await page.getByRole('button', { name: 'Practice battle' }).click();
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
  await page.getByRole('button', { name: 'Practice battle' }).click();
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

/** The size of the repairs scenario's map, in tiles, and the middle of its damaged barracks. */
const REPAIRS_MAP = { width: 10, height: 18 };
const DAMAGED_BARRACKS = { x: 2, y: 14 };

/**
 * How many pixels of the health bar over the damaged barracks are filled, or 0 while it
 * shows none. Its colour depends on the health, so all three are counted.
 */
const barFill = (page: Page, above: { x: number; y: number }) =>
  page.locator('canvas').evaluate((el, { x, y }) => {
    const canvas = el as HTMLCanvasElement;
    const ratio = canvas.width / canvas.clientWidth;
    // The rows just above the footprint, where the bar is.
    const [width, height] = [Math.round(100 * ratio), Math.round(16 * ratio)];
    const data = canvas
      .getContext('2d')
      ?.getImageData(
        Math.round(x * ratio - width / 2),
        Math.round(y * ratio) - height,
        width,
        height,
      ).data;
    let filled = 0;
    // `INTERFACE_INK.healthBad`, `healthHurt` and `healthGood`.
    const inks = [
      [255, 106, 77],
      [240, 185, 58],
      [123, 217, 107],
    ];
    for (let row = 0; row < height; row++) {
      let count = 0;
      for (let column = 0; column < width; column++) {
        const at = (row * width + column) * 4;
        const isInk = inks.some((ink) => ink.every((part, i) => data?.[at + i] === part));
        if (isInk) count++;
      }
      filled = Math.max(filled, count);
    }
    return filled / ratio;
  }, above);

test('a repair bot made in the factory repairs what it is sent to (AC-UNT-008.1, 008.6)', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(120_000);
  await startMission(page, '/?scenario=repairs&debug');
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId('debug-speed-4').click();
  await setDebugSections(page, false);
  const at = await screenPlaces(page, REPAIRS_MAP, { x: 4.5, y: 10.5 });

  // The factory stands on 1..4 x 1..4, and new units stop below its left side.
  // Pressed below its middle, which the top bar covers on a desktop.
  await press(page, isMobile, at(2.5, 3.5));
  await page.getByTestId('make-repairBot').click();
  await expect(page.getByTestId('queued-0')).toBeVisible();
  await expect(page.getByTestId('queued-0')).toHaveCount(0, { timeout: 60_000 });
  await page.getByTestId('action-clear').click();

  // Tapped until it is selected, as it may still be on its way out.
  const bot = at(2.5, 5.5);
  await expect(async () => {
    await press(page, isMobile, bot);
    await expect(page.getByTestId('action-stop')).toBeVisible({ timeout: 2_000 });
  }).toPass();

  // The bar over the barracks shows only while it is repaired, as it isn't selected.
  const top = at(DAMAGED_BARRACKS.x, DAMAGED_BARRACKS.y - 1);
  expect(await barFill(page, top)).toBe(0);
  const barracks = at(DAMAGED_BARRACKS.x, DAMAGED_BARRACKS.y);
  if (isMobile) await page.touchscreen.tap(barracks.x, barracks.y);
  else await page.mouse.click(barracks.x, barracks.y, { button: 'right' });

  await expect.poll(() => barFill(page, top), { timeout: 60_000 }).toBeGreaterThan(0);
  const first = await barFill(page, top);
  await expect.poll(() => barFill(page, top), { timeout: 60_000 }).toBeGreaterThan(first + 5);
  // The tap was an order: the bot is still selected, and the barracks is not.
  await expect(page.getByTestId('action-stop')).toBeVisible();
});

test('a repair bot takes over an enemy building that it is sent to (AC-UNT-010.1, 010.3)', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(120_000);
  await startMission(page, '/?scenario=repairs&debug');
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId('debug-speed-4').click();
  await setDebugSections(page, false);
  const at = await screenPlaces(page, REPAIRS_MAP, { x: 4.5, y: 10.5 });

  await press(page, isMobile, at(6.5, 8.5));
  await expect(page.getByTestId('action-stop')).toBeVisible();
  const barracks = at(2, 9);
  if (isMobile) await page.touchscreen.tap(barracks.x, barracks.y);
  else await page.mouse.click(barracks.x, barracks.y, { button: 'right' });
  await expect(page.getByTestId('notice-open').getByText('Barracks hijacked')).toBeVisible({
    timeout: 60_000,
  });
  // The bot is used up, so no units are selected, and the barracks is the player's.
  await expect(page.getByTestId('action-stop')).toHaveCount(0);
  await press(page, isMobile, barracks);
  await expect(page.getByTestId('make-rifleInfantry')).toBeVisible();
});
