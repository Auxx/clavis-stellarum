import { expect, type Page, test } from '@playwright/test';
import type { CampaignSave } from '../src/app/campaign/save';
import { RESEARCH_BUILDINGS } from '../src/game/campaign/visit';
import { AFTER_MISSION_3, openHub, PHONE_SIZES, setBuildings } from './helpers';

const SIZES = [
  ...PHONE_SIZES,
  { width: 1920, height: 1080 },
  { width: 3440, height: 1440 },
  { width: 5120, height: 1440 },
  { width: 2560, height: 400 },
];

/** Opens the hub and waits until it is drawn. */
async function openCity(page: Page, save?: CampaignSave) {
  await openHub(page, save);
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

test('the building of this visit is shown under construction, and then finished (AC-HUB-007.2)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCity(page, AFTER_MISSION_3);
  const empty = await layer(page, 'square');
  // The same save gives the same picture, so what differs below is the building.
  await openCity(page, AFTER_MISSION_3);
  expect(await layer(page, 'square')).toBe(empty);
  const visit = { ...AFTER_MISSION_3.visit, building: 'market' } as const;
  await openCity(page, { ...AFTER_MISSION_3, visit });
  const started = await layer(page, 'square');
  expect(started).not.toBe(empty);
  await setBuildings(page, ['market']);
  await expect.poll(() => layer(page, 'square')).not.toBe(started);
  expect(await layer(page, 'square')).not.toBe(empty);
});

/** Every two buildings, both finished or either of them still under construction. */
const PAIRS = RESEARCH_BUILDINGS.flatMap((one, index) =>
  RESEARCH_BUILDINGS.slice(index + 1).flatMap((other) =>
    [null, one, other].map((started) => ({
      pair: [one, other],
      started,
      finished: [one, other].filter((id) => id !== started),
    })),
  ),
);

for (const size of [
  { width: 360, height: 640 },
  { width: 640, height: 360 },
  { width: 915, height: 412 },
  // Just too high for the labels of a low screen, where the places are closest.
  { width: 1000, height: 612 },
  { width: 600, height: 609 },
  { width: 1440, height: 900 },
]) {
  test(`there is room for the labels of two buildings at ${size.width} × ${size.height} (AC-HUB-002.5)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    // With research from before, which takes a line of its own on a narrow screen.
    await openHub(page, { ...AFTER_MISSION_3, research: ['strongerWalls'] });
    for (const { pair, started, finished } of PAIRS) {
      await setBuildings(page, finished, started);
      for (const id of pair) await expect(page.getByTestId(`hub-${id}`)).toHaveCount(1);
      const { boxes, signs, points, bar, controls } = await page.evaluate((pair) => {
        const boxOf = (selector: string) => {
          const element = document.querySelector(`app-hub-screen ${selector}`);
          if (!element) throw new Error(`no ${selector}`);
          return element.getBoundingClientRect();
        };
        const all = [...document.querySelectorAll('app-place-marker button')].map((button) => {
          const { left, top, right, bottom } = button.getBoundingClientRect();
          // The sign of news sticks out by 10 pixels.
          const sign = button.querySelector('.sign') ? 10 : 0;
          const name = button.querySelector('.place')?.textContent;
          return { name, left, top: top - sign, right: right + sign, bottom };
        });
        const circle = (element: Element | null) => {
          if (!element) throw new Error('no circle');
          const { x, y, width } = element.getBoundingClientRect();
          return { x: x + width / 2, y: y + width / 2, radius: width / 2 };
        };
        return {
          boxes: all,
          signs: [...document.querySelectorAll('app-place-marker .sign')].map(circle),
          points: pair.map((id) =>
            circle(document.querySelector(`[data-testid="hub-${id}"] .point`)),
          ),
          bar: boxOf('.bar').bottom,
          controls: Math.min(boxOf('app-visit-bar').top, boxOf('.go').top),
        };
      }, pair);
      expect(boxes).toHaveLength(6);
      const covered = boxes.flatMap((box, index) =>
        boxes
          .slice(index + 1)
          .filter(
            (other) =>
              box.right > other.left &&
              other.right > box.left &&
              box.bottom > other.top &&
              other.bottom > box.top,
          )
          .map((other) => [box, other]),
      );
      const which = JSON.stringify({ started, finished });
      expect.soft(covered, which).toEqual([]);
      for (const box of boxes) {
        expect.soft(box.top, which).toBeGreaterThanOrEqual(bar);
        expect.soft(box.bottom, which).toBeLessThanOrEqual(controls);
      }
      // The sign of news on another label stays in sight (AC-HUB-002.2).
      expect(signs).toHaveLength(4);
      for (const point of points) {
        for (const sign of signs) {
          const apart = Math.hypot(point.x - sign.x, point.y - sign.y);
          expect.soft(apart, which).toBeGreaterThan(point.radius + sign.radius);
        }
      }
    }
  });
}
