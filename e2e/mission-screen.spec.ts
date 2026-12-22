import { expect, test, type Page } from '@playwright/test';
import { boxOf, viewportOf } from './helpers';

async function startMission(page: Page) {
  await page.goto('/');
  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
}

async function fillsViewport(page: Page) {
  const box = await boxOf(page.locator('canvas'));
  const size = viewportOf(page);
  expect(Math.round(box.x)).toBe(0);
  expect(Math.round(box.y)).toBe(0);
  expect(Math.round(box.width)).toBe(size.width);
  expect(Math.round(box.height)).toBe(size.height);
}

test('the canvas fills the viewport and stays the same element after a resize (AC-APP-003.1)', async ({
  page,
}) => {
  await startMission(page);
  await fillsViewport(page);
  await page.locator('canvas').evaluate((el) => {
    el.dataset['marker'] = 'same';
  });

  const size = viewportOf(page);
  // Resize, then rotate.
  await page.setViewportSize({ width: size.width + 100, height: size.height - 80 });
  await fillsViewport(page);
  await page.setViewportSize({ width: size.height, height: size.width });
  await fillsViewport(page);

  await expect(page.locator('canvas')).toHaveAttribute('data-marker', 'same');
  await expect(page.locator('canvas')).toHaveCount(1);
});

test('the interface layer lets pointer events through except on its buttons', async ({ page }) => {
  await startMission(page);
  const layer = page.locator('.interface-layer');
  await expect(layer).toHaveCSS('pointer-events', 'none');
  const hit = await page.evaluate(() => document.elementFromPoint(10, 10)?.tagName);
  expect(hit).toBe('CANVAS');
});

test('the page cannot scroll or zoom (AC-APP-003.5)', async ({ page }) => {
  await startMission(page);
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  expect(metrics.scrollW).toBeLessThanOrEqual(metrics.w);
  expect(metrics.scrollH).toBeLessThanOrEqual(metrics.h);

  await page.evaluate(() => window.scrollTo(0, 500));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await expect(page.locator('canvas')).toHaveCSS('touch-action', 'none');
  await expect(page.locator('html')).toHaveCSS('overscroll-behavior', 'none');
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /width=device-width/,
  );
});

test('a ctrl+wheel on the canvas does not zoom the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Wheel input is a desktop thing');
  await startMission(page);
  const prevented = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('No canvas');
    const event = new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, cancelable: true });
    canvas.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(true);
});

test('safe area insets are exposed as CSS variables for the interface layer', async ({ page }) => {
  await startMission(page);
  const vars = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return ['--safe-top', '--safe-right', '--safe-bottom', '--safe-left'].map((name) =>
      style.getPropertyValue(name).trim(),
    );
  });
  for (const value of vars) expect(value).not.toBe('');
});
