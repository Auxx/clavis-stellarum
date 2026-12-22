import { expect, test, type Page } from '@playwright/test';
import { boxOf, pinchOut, setSafeAreaInsets, viewportOf, zoomOf } from './helpers';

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
  const hits = await page.evaluate(() => {
    // Built by hand, like a button in a child component would be: without the
    // mission screen's own style scope.
    const button = document.createElement('button');
    button.textContent = 'Test';
    button.style.cssText = 'position: absolute; left: 100px; top: 100px; width: 50px; height: 50px';
    document.querySelector('.interface-layer')?.append(button);
    return [
      document.elementFromPoint(10, 10)?.tagName,
      document.elementFromPoint(125, 125)?.tagName,
    ];
  });
  expect(hits).toEqual(['CANVAS', 'BUTTON']);
});

test('the page cannot scroll or refresh (AC-APP-003.5)', async ({ page }) => {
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
});

test('a pinch does not zoom the page, on either screen (AC-APP-003.5)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await page.goto('/');
  await pinchOut(page);
  expect(await zoomOf(page)).toBe(1);

  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
  await pinchOut(page);
  expect(await zoomOf(page)).toBe(1);
});

test('a touchpad pinch does not zoom the page, on either screen (AC-APP-003.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no touchpad');
  // Most browsers report the pinch as Ctrl + wheel, and Safari as gesture
  // events, which only Safari can send for real.
  const pinchIsPrevented = async () => {
    await page.evaluate(() => {
      document.documentElement.dataset['prevented'] = '';
      window.addEventListener(
        'wheel',
        (event) => {
          document.documentElement.dataset['prevented'] = String(event.defaultPrevented);
        },
        { once: true },
      );
    });
    const size = viewportOf(page);
    await page.mouse.move(size.width / 2, size.height / 4);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect(page.locator('html')).toHaveAttribute('data-prevented', 'true');

    const gestures = await page.evaluate(() =>
      ['gesturestart', 'gesturechange'].map((type) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        document.elementFromPoint(100, 100)?.dispatchEvent(event);
        return event.defaultPrevented;
      }),
    );
    expect(gestures).toEqual([true, true]);
  };

  await page.goto('/');
  await pinchIsPrevented();
  await page.getByRole('button').click();
  await expect(page.locator('canvas')).toBeVisible();
  await pinchIsPrevented();
});

test('the interface layer keeps its content clear of the notch (AC-APP-003.4)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
  await setSafeAreaInsets(page, { top: 50, right: 30, bottom: 20, left: 40 });
  await startMission(page);
  await page.locator('.interface-layer').evaluate((layer) => {
    const content = document.createElement('div');
    content.id = 'content';
    content.style.height = '100%';
    layer.append(content);
  });
  const box = await boxOf(page.locator('#content'));
  const size = viewportOf(page);
  expect(box).toEqual({ x: 40, y: 50, width: size.width - 70, height: size.height - 70 });
});
