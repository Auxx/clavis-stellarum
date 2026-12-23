import { expect, test, type Page } from '@playwright/test';
import { boxOf, drag, pictureOf, viewportOf } from './helpers';

/** Where a place on the map is on the screen, with the camera where the mission starts. */
function onScreen(page: Page, isMobile: boolean, x: number, y: number) {
  const { width, height } = viewportOf(page);
  // The mobile camp stands on `B`, at (8.5, 32.5), which is the middle of a phone's screen.
  // A desktop screen is wide enough for the map's edge to hold the view to the left.
  const zoom = isMobile ? 40 : 24;
  const middle = isMobile ? { x: width / 2, column: 8.5 } : { x: 0, column: 0 };
  return { x: middle.x + (x - middle.column) * zoom, y: height / 2 + (y - 32.5) * zoom };
}

/** Starts the mission and deploys the mobile camp where it stands. */
async function deploy(page: Page, isMobile: boolean) {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
  const camp = onScreen(page, isMobile, 8.5, 32.5);
  if (isMobile) await page.touchscreen.tap(camp.x, camp.y);
  else await page.mouse.click(camp.x, camp.y);
  await page.getByTestId('deploy-start').click();
  await page.getByTestId('deploy-confirm').click();
}

test('a fuel plant is dragged into place on a phone, confirmed and rises (AC-BLD-002.4, 002.5)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await deploy(page, true);
  await page.getByTestId('build-menu').tap();
  const fuelPlant = page.getByTestId('build-fuelPlant');
  await expect(page.getByTestId('build-barracks')).toBeDisabled();
  await expect(page.getByTestId('build-barracks')).toContainText('Needs fuel plant first');
  // Once the camp centre has risen.
  await expect(fuelPlant).toBeEnabled({ timeout: 15_000 });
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
  await expect(page.getByRole('status')).toContainText('Something is in the way');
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
  await expect(page.getByTestId('build-menu')).toBeVisible();
  // Selecting it shows how far it has risen.
  const place = onScreen(page, true, 12, 33);
  await page.touchscreen.tap(place.x, place.y);
  const progress = page.locator('app-construction-progress progress');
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
  await page.getByTestId('build-menu').click();
  const fuelPlant = page.getByTestId('build-fuelPlant');
  await expect(fuelPlant).toBeEnabled({ timeout: 15_000 });
  await fuelPlant.click();
  const place = onScreen(page, false, 12, 33);
  await page.mouse.move(place.x, place.y);
  const cancel = page.getByTestId('build-cancel');
  await expect(cancel).toBeVisible();
  await expect(page.getByTestId('build-confirm')).toHaveCount(0);
  await page.mouse.click(place.x, place.y, { button: 'right' });
  await expect(cancel).toHaveCount(0);

  await page.getByTestId('build-menu').click();
  await fuelPlant.click();
  await page.mouse.move(place.x, place.y);
  await page.mouse.click(place.x, place.y);
  await expect(cancel).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.mouse.click(place.x, place.y);
  await expect(page.getByTestId('site-cancel')).toBeVisible();
});
