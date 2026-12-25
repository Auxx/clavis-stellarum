import { expect, type Page, test } from '@playwright/test';
import type { CampaignSave } from '../src/app/campaign/save';
import { CITY_BUILDINGS } from '../src/app/hub/city-buildings';
import { fitCity, project } from '../src/app/hub/perspective';
import { HUB_BUILDINGS, type HubBuilding } from '../src/game/campaign/visit';
import { AFTER_MISSION_3, boxOf, openHub, PHONE_SIZES } from './helpers';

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

/**
 * Finishes the building of this visit, as winning the next mission does. A save can't show that yet,
 * because nobody in the hub has anything to say after mission 4.
 */
async function finishBuilding(page: Page) {
  await page.evaluate(() => {
    interface Progress {
      buildings: unknown[];
      visit: { building: unknown };
    }
    const { ng } = window as unknown as {
      ng: {
        getComponent(el: Element | null): {
          campaign: { progress: { update(change: (now: Progress) => Progress): void } };
        };
        applyChanges(component: object): void;
      };
    };
    const app = ng.getComponent(document.querySelector('app-root'));
    app.campaign.progress.update((now) => ({
      ...now,
      buildings: [now.visit.building],
      visit: { ...now.visit, building: null },
    }));
    ng.applyChanges(app);
  });
}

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
  await finishBuilding(page);
  await expect.poll(() => layer(page, 'square')).not.toBe(started);
  expect(await layer(page, 'square')).not.toBe(empty);
});

/** What is on the markers of the finished buildings, as in the prototype (D-5.15). */
const FINISHED: Readonly<Record<HubBuilding, string>> = {
  clinic: 'Implant tuning',
  workshop: 'Grid rerouting',
  market: 'Research',
};
const NAMES: Readonly<Record<HubBuilding, string>> = {
  clinic: 'Clinic',
  workshop: 'Workshop',
  market: 'Market',
};

/** Every two buildings, both finished or either of them still under construction. */
const PAIRS = HUB_BUILDINGS.flatMap((one, index) =>
  HUB_BUILDINGS.slice(index + 1).flatMap((other) =>
    [undefined, one, other].map((started) =>
      [one, other].map((id) => ({
        id,
        above: id === started ? 'Under construction' : FINISHED[id],
      })),
    ),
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
    await openHub(page);
    const city = await page
      .locator('app-city-view')
      .evaluate(({ clientWidth: width, clientHeight: height }) => ({ width, height }));
    const fit = fitCity(city.width, city.height);
    const bar = await boxOf(page.locator('app-hub-screen .bar'));
    const next = await boxOf(page.getByTestId('hub-next'));
    const places = CITY_BUILDINGS.map(({ id, marker, makesWay }) => {
      const { x, y } = project(...marker);
      return { id, name: NAMES[id], makesWay, x: fit.x + x * fit.scale, y: fit.y + y * fit.scale };
    });
    for (const pair of PAIRS) {
      const markers = pair.map(({ id, above }) => {
        const place = places.find((one) => one.id === id);
        if (!place) throw new Error(`no place for ${id}`);
        return { ...place, above };
      });
      // The hub has no markers for the buildings yet, so these are copies of one that it has.
      const { boxes, signs, points } = await page.evaluate((markers) => {
        const scene = document.querySelector('app-hub-screen .scene');
        const model = document.querySelector('app-place-marker:not(.aside)');
        if (!scene || !model) throw new Error('no marker');
        const copies = markers.map(({ x, y, above, name, makesWay }) => {
          const copy = model.cloneNode(true) as HTMLElement;
          copy.classList.add('building', ...(makesWay ? [makesWay] : []));
          copy.style.left = `${x}px`;
          copy.style.top = `${y}px`;
          for (const [part, text] of [
            ['.person', above],
            ['.place', name],
          ] as const) {
            const element = copy.querySelector(part);
            if (element) element.textContent = text;
          }
          copy.querySelector('.sign')?.remove();
          scene.append(copy);
          return copy;
        });
        const all = [...scene.querySelectorAll('app-place-marker button')].map((button) => {
          const { left, top, right, bottom } = button.getBoundingClientRect();
          // The sign of news sticks out by 10 pixels.
          const sign = button.querySelector('.sign') ? 10 : 0;
          const name = button.querySelector('.place')?.textContent;
          return { name, left, top: top - sign, right: right + sign, bottom };
        });
        const circle = (element: Element) => {
          const { x, y, width } = element.getBoundingClientRect();
          return { x: x + width / 2, y: y + width / 2, radius: width / 2 };
        };
        const signs = [...scene.querySelectorAll('.sign')].map(circle);
        const points = copies.flatMap((copy) => [...copy.querySelectorAll('.point')]).map(circle);
        for (const copy of copies) copy.remove();
        return { boxes: all, signs, points };
      }, markers);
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
      expect.soft(covered, JSON.stringify(pair)).toEqual([]);
      for (const box of boxes) {
        expect.soft(box.top).toBeGreaterThanOrEqual(bar.y + bar.height);
        expect.soft(box.bottom).toBeLessThanOrEqual(next.y);
      }
      // The sign of news on another label stays in sight (AC-HUB-002.2).
      expect(signs).toHaveLength(4);
      expect(points).toHaveLength(2);
      for (const point of points) {
        for (const sign of signs) {
          const apart = Math.hypot(point.x - sign.x, point.y - sign.y);
          expect.soft(apart, JSON.stringify(pair)).toBeGreaterThan(point.radius + sign.radius);
        }
      }
    }
  });
}
