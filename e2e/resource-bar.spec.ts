import { expect, type Locator, type Page, test } from '@playwright/test';
import { boxOf, goHome, press, setSafeAreaInsets, slidIn, viewportOf } from './helpers';

async function startMission(page: Page) {
  // It has a finished camp centre, whose menu the bar must stay clear of.
  await page.goto('/?scenario=buildings');
  await page.getByRole('button', { name: 'Practice battle' }).click();
  await expect(page.locator('canvas')).toBeVisible();
}

type Box = Awaited<ReturnType<typeof boxOf>>;

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** The boxes of every element that is shown. */
async function boxesOf(locator: Locator): Promise<Box[]> {
  return Promise.all((await locator.all()).map((element) => boxOf(element)));
}

for (const [orientation, size] of [
  ['portrait', { width: 360, height: 640 }],
  ['landscape', { width: 640, height: 360 }],
] as const) {
  test(`the resource bar fits on the smallest screen in ${orientation} (AC-APP-003.2, AC-APP-003.3)`, async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
    const insets = { top: 24, right: 0, bottom: 16, left: 0 };
    if (orientation === 'landscape') Object.assign(insets, { top: 0, right: 30, left: 30 });
    await page.setViewportSize(size);
    await setSafeAreaInsets(page, insets);
    await startMission(page);
    const at = await goHome(page);
    await press(page, isMobile, at(2.5, 2.5));
    const menu = page.locator('app-construction-menu section');
    await expect(menu).toBeVisible();
    await slidIn(page);

    const bar = page.locator('app-resource-bar dl');
    await expect(bar).toBeVisible();
    await expect(page.getByTestId('resource-substrate')).toHaveText(/^[\d,]+$/);
    await expect(page.getByTestId('resource-water')).toHaveText(/^[\d,]+$/);
    await expect(page.getByTestId('resource-fuel')).toHaveText(/^\s*\d+ \/ \d+/);
    // The scenario has a finished pump, so the water per second shows too.
    const rate = page.getByTestId('resource-water-rate').locator('[aria-hidden="true"]');
    await expect(rate).toHaveText(/^\+\d+\.\d\/s$/);

    // Long amounts and the fuel warning, as late in a mission. No test scenario reaches
    // them, so they are written in, in the same elements the bar uses for them.
    await page.getByTestId('resource-substrate').evaluate((term) => (term.textContent = '88,888'));
    await page.getByTestId('resource-water').evaluate((term) => (term.textContent = '8,888'));
    await rate.evaluate((term) => (term.textContent = '+12.0/s'));
    await page.getByTestId('resource-fuel').evaluate((term) => {
      term.textContent = '1,880 / 1,880 ';
      const warning = document.createElement('strong');
      warning.textContent = 'Low';
      // The attribute that the component's own styles select by.
      for (const { name } of term.attributes) {
        if (name.startsWith('_ngcontent')) warning.setAttribute(name, '');
      }
      term.append(warning);
      term.parentElement?.classList.add('short');
    });

    // Inside the safe area, and all of it shown on one line.
    const box = await boxOf(bar);
    const { width, height } = viewportOf(page);
    expect(box.y).toBeGreaterThanOrEqual(insets.top);
    expect(box.x).toBeGreaterThanOrEqual(insets.left);
    expect(box.x + box.width).toBeLessThanOrEqual(width - insets.right);
    expect(box.y + box.height).toBeLessThanOrEqual(height - insets.bottom);
    expect(await bar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(box.height).toBeLessThan(40);

    // Clear of the action bar and of the construction menu.
    for (const other of await boxesOf(
      page.locator('app-action-bar button, app-construction-menu section'),
    )) {
      expect(overlaps(box, other)).toBe(false);
    }
  });
}
