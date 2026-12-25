import { expect, type Page, test } from '@playwright/test';
import { openHub, PHONE_SIZES } from './helpers';

const SIZES = [
  ...PHONE_SIZES,
  { width: 1920, height: 1080 },
  { width: 3440, height: 1440 },
  { width: 5120, height: 1440 },
  { width: 2560, height: 400 },
];

/** Opens the hub and waits until it is drawn. */
async function openCity(page: Page) {
  await openHub(page);
  await expect
    .poll(
      () =>
        page.locator('canvas[data-layer="back"]').evaluate((el) => (el as HTMLCanvasElement).width),
      // WebKit without a graphics card sometimes takes more than 5 seconds to draw a big city.
      { timeout: 30_000 },
    )
    .toBeGreaterThan(300);
}

/** The picture of a layer. */
const layer = (page: Page, id: string) =>
  page
    .locator(`canvas[data-layer="${id}"]`)
    .evaluate((el) => (el as HTMLCanvasElement).toDataURL());

for (const { width, height } of SIZES) {
  test(`the city fills ${width} × ${height} without stretching (AC-HUB-001.1)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openCity(page);
    const seen = await page.locator('canvas[data-layer="back"]').evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no context');
      const { left, top, right, bottom } = canvas.getBoundingClientRect();
      const bar = document.querySelector('app-hub-screen .bar')?.getBoundingClientRect().bottom;
      const corners = [
        [0, 0],
        [canvas.width - 1, 0],
        [0, canvas.height - 1],
        [canvas.width - 1, canvas.height - 1],
      ] as const;
      return {
        box: { left, top, right, bottom },
        bar,
        // The same number of pixels to a CSS pixel both ways.
        stretch: canvas.width / (right - left) / (canvas.height / (bottom - top)),
        opaque: corners.every(([x, y]) => context.getImageData(x, y, 1, 1).data[3] === 255),
      };
    });
    expect(seen.stretch).toBeCloseTo(1, 2);
    expect(seen.opaque).toBe(true);
    expect(seen.box.left).toBeLessThanOrEqual(0);
    expect(seen.box.top).toBeLessThanOrEqual(seen.bar ?? 0);
    expect(seen.box.right).toBeGreaterThanOrEqual(width);
    expect(seen.box.bottom).toBeGreaterThanOrEqual(height);
  });
}

test('small things in the city move (AC-HUB-001.7)', async ({ page }) => {
  await openCity(page);
  const before = await layer(page, 'fan');
  await expect.poll(() => layer(page, 'fan')).not.toBe(before);
});

test('nothing in the city moves for who asks for less motion (AC-HUB-001.7)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCity(page);
  const ids = await page
    .locator('canvas[data-layer]')
    .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset['layer'] ?? ''));
  expect(ids).toContain('window-0');
  const pictures = () => Promise.all(ids.map((id) => layer(page, id)));
  const before = await pictures();
  await page.waitForTimeout(500);
  expect(await pictures()).toEqual(before);
});
