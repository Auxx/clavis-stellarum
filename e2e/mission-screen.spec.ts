import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  boxOf,
  drag,
  goHome,
  pictureOf,
  pinchOut,
  press,
  setDebugSections,
  setSafeAreaInsets,
  startMission,
  viewportOf,
  zoomOf,
  slidIn,
  startZoom,
} from './helpers';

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
      // Below the top bar, which takes them.
      document.elementFromPoint(10, 60)?.tagName,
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

  await startMission(page);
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
  // Nothing listens before the game has started.
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await pinchIsPrevented();
  await startMission(page);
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
  // Below the resource bar too, which is 2.75rem high and keeps clear of the notch itself.
  const bar = 44;
  expect(box).toEqual({
    x: 40,
    y: 50 + bar,
    width: size.width - 70,
    height: size.height - 70 - bar,
  });
});

test("the mission starts at blue's start (AC-MAP-002.4)", async ({ page }) => {
  await startMission(page);
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  // Centred on the middle of `B`, at (8.5, 32.5), but never past the left edge.
  const left = Math.max(8.5 - width / 2 / zoom, 0);
  const top = 32.5 - height / 2 / zoom;

  /** Whether the canvas is blue at a map position, as only ice is. */
  const isIceAt = (x: number, y: number) =>
    page.locator('canvas').evaluate(
      (el, at) => {
        const canvas = el as HTMLCanvasElement;
        const ratio = canvas.width / canvas.clientWidth;
        const pixel = canvas
          .getContext('2d')
          ?.getImageData(Math.round(at.x * ratio), Math.round(at.y * ratio), 1, 1).data;
        const [red = 0, , blue = 0] = pixel ?? [];
        return blue > red;
      },
      { x: (x - left) * zoom, y: (y - top) * zoom },
    );

  // The western ice deposit covers x from 10 to 12 and y from 24 to 26. A wrong
  // zoom or centre would move its edges. The upper half fades into the fog.
  await expect.poll(() => isIceAt(11, 25.5)).toBe(true);
  expect(await isIceAt(10.3, 25.5)).toBe(true);
  expect(await isIceAt(11.7, 25.7)).toBe(true);
  expect(await isIceAt(9.7, 25.5)).toBe(false);
  expect(await isIceAt(12.3, 25.5)).toBe(false);
  expect(await isIceAt(11, 26.3)).toBe(false);
});

test('the wheel zooms the map and does not scroll the page (AC-MAP-002.2, AC-APP-003.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no wheel');
  await startMission(page);
  await page.evaluate(() => {
    // Something to scroll, so that only the canvas stops it.
    document.documentElement.style.cssText = 'height: 5000px; overflow: auto';
    document.body.style.cssText = 'height: 5000px; overflow: visible';
    window.addEventListener('wheel', (event) => {
      document.documentElement.dataset['prevented'] = String(event.defaultPrevented);
    });
  });
  const before = await pictureOf(page);
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, 200);
  await expect(page.locator('html')).toHaveAttribute('data-prevented', 'true');
  await expect.poll(() => pictureOf(page)).not.toBe(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('a finger or the middle mouse button drags the map, and keys move it (AC-MAP-002.1)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile && browserName !== 'chromium', 'Needs touch input through CDP');
  await startMission(page);
  const start = await pictureOf(page);
  if (isMobile) {
    await drag(page, { x: 300, y: 500 }, { x: 100, y: 400 });
  } else {
    await page.mouse.move(700, 500);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(500, 300, { steps: 4 });
    await page.mouse.up({ button: 'middle' });
  }
  await expect.poll(() => pictureOf(page)).not.toBe(start);

  const dragged = await pictureOf(page);
  await page.keyboard.down('s');
  await expect.poll(() => pictureOf(page)).not.toBe(dragged);
  await page.keyboard.up('s');
});

test('dragging after a long press does not move the map (AC-CTL-001.3)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== 'chromium', 'Needs touch input through CDP');
  await startMission(page);
  const start = await pictureOf(page);
  // Over empty ground: a box over the units would select them, and that shows.
  const [from, to] = [
    { x: 300, y: 200 },
    { x: 100, y: 100 },
  ];
  await drag(page, from, to, 700);
  expect(await pictureOf(page)).toBe(start);
  // The same drag without the wait does move it.
  await drag(page, from, to);
  await expect.poll(() => pictureOf(page)).not.toBe(start);
});

test('a unit is selected and sent somewhere, by touch or mouse (AC-CTL-001.1, AC-CTL-002.1)', async ({
  page,
  isMobile,
}) => {
  await startMission(page);
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  // The tank stands two tiles below the middle of `B`, at (8.5, 32.5).
  const tank = {
    x: isMobile ? width / 2 : 8.5 * zoom,
    y: height / 2 + 2 * zoom,
  };
  const target = { x: tank.x + 3 * zoom, y: tank.y + 2 * zoom };
  const order = () =>
    isMobile
      ? page.touchscreen.tap(target.x, target.y)
      : page.mouse.click(target.x, target.y, { button: 'right' });

  const start = await pictureOf(page);
  await order();
  // Nothing is selected yet.
  expect(await pictureOf(page)).toBe(start);

  // Not so soon that it makes a double tap.
  await page.waitForTimeout(400);
  if (isMobile) await page.touchscreen.tap(tank.x, tank.y);
  else await page.mouse.click(tank.x, tank.y);
  await order();
  await expect.poll(() => pictureOf(page)).not.toBe(start);
  // Once the mark has faded, only the tank's new place is left.
  await page.waitForTimeout(3000);
  expect(await pictureOf(page)).not.toBe(start);
});

test('a right click on the map does not open a menu', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no right button');
  await startMission(page);
  await page.evaluate(() => {
    window.addEventListener('contextmenu', (event) => {
      document.documentElement.dataset['prevented'] = String(event.defaultPrevented);
    });
  });
  await page.mouse.click(300, 300, { button: 'right' });
  await expect(page.locator('html')).toHaveAttribute('data-prevented', 'true');
});

test('the debug overlay is shown only with ?debug (AC-APP-004.3)', async ({ page }) => {
  const fps = page.getByTestId('debug-fps');

  await startMission(page);
  await expect(page.locator('app-debug-overlay')).toHaveCount(0);
  await expect(page.getByTestId('debug-section-resources')).toHaveCount(0);

  await startMission(page, 'test-mission', { debug: true });
  await expect.poll(async () => Number(await fps.textContent())).toBeGreaterThan(0);
  for (const name of ['tick-average', 'tick-worst', 'behind', 'dropped', 'units', 'start']) {
    await expect(page.getByTestId(`debug-${name}`)).toHaveText(/^\d+(\.\d+)?$/);
  }
});

for (const size of [undefined, { width: 412, height: 915 }, { width: 360, height: 640 }]) {
  const name = size ? `at ${size.width} pixels wide` : 'at the size of the device';
  test(`the debug overlay is in the upper right corner, clear of the panels, ${name} (AC-APP-004.3)`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
    test.skip(!!size && !isMobile, 'The narrow screens are phones');
    if (size) await page.setViewportSize(size);
    const insets = { top: 24, right: 8, bottom: 16, left: 0 };
    await setSafeAreaInsets(page, insets);
    await startMission(page, 'buildings', { debug: true });
    const overlay = page.locator('app-debug-overlay .panel');
    await expect(page.locator('app-debug-overlay dl')).toBeVisible();

    /** The overlay is in its corner, and leaves the panel free, with every section open. */
    async function expectClearOf(panel: Locator) {
      await expect(panel).toBeVisible();
      await slidIn(page);
      await setDebugSections(page, true);
      const box = await boxOf(overlay);
      const bar = await boxOf(page.locator('app-resource-bar dl'));
      const right = viewportOf(page).width - insets.right;
      expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
      expect(box.x + box.width).toBeLessThanOrEqual(right);
      expect(box.x + box.width).toBeGreaterThan(right - 12);
      const other = await boxOf(panel);
      expect(box.x, JSON.stringify({ box, other })).toBeGreaterThanOrEqual(other.x + other.width);
    }

    const at = await goHome(page);
    await press(page, isMobile, at(2.5, 2.5));
    await expectClearOf(page.locator('app-construction-menu section'));

    // The finished barracks of blue stands on 5..6 x 8..9.
    await page.getByTestId('action-clear').click();
    await setDebugSections(page, false);
    // Low on it, because the closed debug panel reaches over its middle on the smallest phone.
    await press(page, isMobile, at(6, 9.8));
    await expectClearOf(page.locator('app-production-panel section'));
  });
}

test('substrate added in the debug panel pays for a building (AC-APP-006.2)', async ({
  page,
  isMobile,
}) => {
  await startMission(page, 'buildings', { debug: true });
  const at = await goHome(page);
  const centre = at(2.5, 2.5);
  const stored = async () =>
    Number((await page.getByTestId('resource-substrate').innerText()).replace(/\D/g, ''));
  const factory = page.getByTestId('build-vehicleFactory');
  const activate = (testId: string) =>
    isMobile ? page.getByTestId(testId).tap() : page.getByTestId(testId).click();
  await press(page, isMobile, centre);

  // Spend it on units until the vehicle factory costs too much.
  await page.getByTestId('action-clear').click();
  await press(page, isMobile, at(6, 2));
  while (await page.getByTestId('make-harvester').isEnabled()) {
    const before = await stored();
    await activate('make-harvester');
    await expect.poll(stored).toBeLessThan(before);
  }
  await page.getByTestId('action-clear').click();
  // It covers the camp centre until the next frame, and would take the press.
  await expect(page.locator('app-production-panel section')).toHaveCount(0);
  await press(page, isMobile, centre);
  await expect(factory).toBeDisabled();
  await expect(factory).toContainText('Not enough substrate');

  const poor = await stored();
  await activate('debug-section-resources');
  await activate('debug-add-substrate');
  await expect.poll(stored).toBe(poor + 1000);
  await expect(factory).toBeEnabled();
  await activate('build-vehicleFactory');
  await expect(page.getByTestId('build-cancel')).toBeVisible();
});

for (const size of [undefined, { width: 360, height: 640 }]) {
  const name = size ? `and fit at ${size.width} × ${size.height}` : 'at the size of the device';
  test(`the raids in the debug panel wait for a refinery, ${name} (AC-APP-006.5)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!!size && !isMobile, 'The narrow screens are phones');
    if (size) await page.setViewportSize(size);
    await startMission(page, 'test-mission', { debug: true });
    await page.getByTestId('debug-section-raids').click();
    const section = page.locator('app-raid-timers');
    await expect(section.locator('p')).toHaveText('Waiting for a substrate refinery');
    const rows = section.getByRole('list', { name: 'Next raids' }).getByRole('listitem');
    await expect(rows).toHaveCount(4);
    await expect(rows.first().locator('span')).toHaveText(
      'Raid 1, route 1: 2 rifle infantry, in 4:00',
    );

    const panel = page.locator('app-debug-overlay .panel');
    const box = await boxOf(panel);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewportOf(page).width);
    // Everything wraps, so that the panel only ever scrolls up and down.
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows.last()).toBeInViewport({ ratio: 1 });
  });
}

test('a raid is sent at once from the debug panel (AC-APP-006.6)', async ({ page, isMobile }) => {
  await startMission(page, 'raids', { debug: true });
  const section = page.locator('app-raid-timers');
  const activate = (target: Locator) => (isMobile ? target.tap() : target.click());
  await activate(page.getByTestId('debug-section-raids'));
  const send = section.getByRole('button', { name: 'Send now, raid 1' });
  await expect(send).toBeEnabled();
  const box = await boxOf(send);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);

  await activate(send);
  const onTheWay = section.getByRole('list', { name: 'Raids on their way' }).getByRole('listitem');
  await expect(onTheWay).toHaveText('Raid 1, route 1, sent by hand: 2 units left');
  // The button stays where it was, for the next press.
  expect(await boxOf(send)).toEqual(box);
  await activate(send);
  await expect(onTheWay).toHaveCount(2);
  const next = section.getByRole('list', { name: 'Next raids' }).getByRole('listitem');
  await expect(next.first()).toContainText('Raid 1, route 1');
});

test('the space bar pauses and Enter presses while the debug panel has the focus (D-29.2)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await startMission(page, 'test-mission', { debug: true });
  const heading = page.getByTestId('debug-section-resources');
  const toggle = page.getByTestId('pause-toggle');
  await heading.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Continue');
  await expect(heading).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Pause');
  await page.keyboard.press('Enter');
  await expect(heading).toHaveAttribute('aria-expanded', 'true');

  const substrate = page.getByTestId('resource-substrate');
  const before = Number((await substrate.innerText()).replace(/\D/g, ''));
  await page.getByTestId('debug-add-substrate').focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveText('Continue');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(substrate).toHaveText((before + 1000).toLocaleString('en-GB'));
});

test('the map is covered until a unit comes near (AC-MAP-003.1)', async ({ page, isMobile }) => {
  await startMission(page);
  const { width, height } = viewportOf(page);
  const zoom = startZoom(page);
  const left = Math.max(8.5 - width / 2 / zoom, 0);
  const at = (x: number, y: number) => ({
    x: (x - left) * zoom,
    y: (y - 32.5) * zoom + height / 2,
  });
  const colourAt = (point: { x: number; y: number }) =>
    page.locator('canvas').evaluate((el, { x, y }) => {
      const canvas = el as HTMLCanvasElement;
      const ratio = canvas.width / canvas.clientWidth;
      const context = canvas.getContext('2d');
      return [...(context?.getImageData(x * ratio, y * ratio, 1, 1).data ?? [])].slice(0, 3);
    }, point);
  // A tile beyond the edge of what the infantry at (10.5, 32.5) see, where nothing shows, and
  // where the tank is sent to see it. North on a phone, above the middle of the tile, because
  // below it the fog already begins to fade. A desktop's screen is wide and low, so east there.
  const place = isMobile ? at(8.5, 23.2) : at(19.5, 32.5);
  // Browsers round a scaled picture differently, by 1.
  const isFog = async () => {
    const colour = await colourAt(place);
    return [43, 32, 25].every((part, i) => Math.abs(part - (colour[i] ?? 0)) <= 2);
  };
  await expect.poll(() => colourAt(at(8.5, 36.5))).not.toEqual([0, 0, 0]);
  expect(await isFog()).toBe(true);

  const tank = at(8.5, 34.5);
  const target = isMobile ? at(5.5, 28.5) : at(16.5, 32.5);
  if (isMobile) {
    await page.touchscreen.tap(tank.x, tank.y);
    await page.touchscreen.tap(target.x, target.y);
  } else {
    await page.mouse.click(tank.x, tank.y);
    await page.mouse.click(target.x, target.y, { button: 'right' });
  }
  await expect.poll(isFog).toBe(false);
});

test('the fog can be hidden in the debug panel, also while paused (AC-APP-006.4)', async ({
  page,
}) => {
  await startMission(page, 'test-mission', { debug: true });
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('debug-section-view').click();
  const covered = await pictureOf(page);
  const toggle = page.getByTestId('debug-hide-fog');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => pictureOf(page)).not.toBe(covered);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => pictureOf(page)).toBe(covered);
});

for (const size of [undefined, { width: 360, height: 640 }]) {
  const name = size ? `and fit at ${size.width} × ${size.height}` : 'at the size of the device';
  test(`the weapon ranges are set with sliders in the debug panel, ${name} (AC-APP-006.7)`, async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!!size && !isMobile, 'The narrow screens are phones');
    if (size) await page.setViewportSize(size);
    // The clipboard refuses, on every browser alike.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined }),
    );
    await startMission(page, 'unit-gallery', { debug: true });
    const activate = (testId: string) =>
      isMobile ? page.getByTestId(testId).tap() : page.getByTestId(testId).click();
    await setDebugSections(page, false);
    await activate('debug-section-view');
    await activate('debug-show-ranges');
    await activate('debug-section-view');
    await activate('debug-section-weapon-ranges');
    const section = page.locator('app-weapon-ranges');
    await expect(section).toContainText('Select a unit with a weapon');

    // Blue's tank stands on (8.5, 32.5), in the middle of the screen from top to bottom.
    const { width, height } = viewportOf(page);
    const zoom = startZoom(page);
    const left = Math.max(8.5 - width / 2 / zoom, 0);
    await press(page, isMobile, { x: (8.5 - left) * zoom, y: height / 2 });
    const slider = page.getByRole('slider', { name: 'Main tank' });
    await expect(slider).toHaveValue('5.5');
    // Not before, because on a phone the dialog covers the tank.
    await activate('pause-toggle');
    const before = await pictureOf(page);

    // The outline follows although the mission is paused.
    const box = await boxOf(slider);
    expect(box.height).toBeGreaterThanOrEqual(44);
    const y = box.y + box.height / 2;
    const from = { x: box.x + box.width * 0.42, y };
    const to = { x: box.x + box.width - 1, y };
    if (isMobile && browserName === 'chromium') {
      await drag(page, from, to);
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 4 });
      await page.mouse.up();
    }
    await expect(slider).toHaveValue('12');
    await expect(section).toContainText('12 (starts at 5.5)');
    await expect(section).toContainText('Longer than it sees (7)');
    await expect.poll(() => pictureOf(page)).not.toBe(before);

    if (!isMobile) {
      // The arrow keys belong to the slider, and the view stays: the picture comes back.
      await slider.focus();
      const far = await pictureOf(page);
      await page.keyboard.press('ArrowLeft', { delay: 100 });
      await expect(slider).toHaveValue('11.5');
      await page.keyboard.press('ArrowRight', { delay: 100 });
      await expect(slider).toHaveValue('12');
      await expect.poll(() => pictureOf(page)).toBe(far);
    }

    await activate('debug-copy-ranges');
    const field = section.getByRole('textbox');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(/Main tank: 12 \(was 5\.5\)/);
    // Everything wraps, so that the panel only ever scrolls up and down.
    const panel = page.locator('app-debug-overlay .panel');
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

    await activate('debug-reset-ranges');
    await expect(slider).toHaveValue('5.5');
    await expect.poll(() => pictureOf(page)).toBe(before);
    await expect(field).toHaveCount(0);
  });
}
