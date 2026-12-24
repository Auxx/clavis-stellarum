import { expect, type Page, test } from '@playwright/test';
import { AFTER_MISSION_1, boxOf, drag, openHub, readToTheEnd, viewportOf } from './helpers';

const PEOPLE = ['dietz', 'penrose', 'brandt', 'roux'];
const PHONE = { width: 360, height: 640 };

const newsOf = (page: Page, id: string) => page.getByTestId(`hub-${id}`).getByTestId('news');
const scrolled = (page: Page) => page.getByTestId('hub-pan').evaluate((pan) => pan.scrollLeft);

/** Whether the middle of a marker's label is on the screen. */
async function inView(page: Page, person: string) {
  const { x, width } = await boxOf(page.getByTestId(`hub-${person}`));
  const middle = x + width / 2;
  return middle > 0 && middle < viewportOf(page).width;
}

for (const size of [
  PHONE,
  { width: 640, height: 360 },
  { width: 915, height: 412 },
  // Just too high for the labels of a low screen, where the places are closest.
  { width: 1000, height: 612 },
  { width: 1440, height: 900 },
  // So wide that the top of the city is cut off.
  { width: 2560, height: 400 },
]) {
  test(`no label covers another or is cut off at ${size.width} × ${size.height} (AC-HUB-002.5)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openHub(page);
    const bar = await boxOf(page.locator('app-hub-screen .bar'));
    const next = await boxOf(page.getByTestId('hub-next'));
    const pan = page.getByTestId('hub-pan');
    const [offset, width] = await pan.evaluate((el) => [el.scrollLeft, el.scrollWidth] as const);
    const boxes = [];
    for (const person of PEOPLE) {
      const label = await boxOf(page.getByTestId(`hub-${person}`));
      const sign = await boxOf(newsOf(page, person));
      // With its sign, which sticks out at the top and on the right.
      boxes.push({
        left: label.x,
        top: sign.y,
        right: sign.x + sign.width,
        bottom: label.y + label.height,
      });
    }
    for (const [index, box] of boxes.entries()) {
      expect(box.left + offset).toBeGreaterThanOrEqual(0);
      expect(box.right + offset).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(bar.y + bar.height);
      // Above the buttons at the bottom, wherever the city is scrolled to.
      expect(box.bottom).toBeLessThanOrEqual(next.y);
      for (const other of boxes.slice(index + 1)) {
        const apart =
          box.right <= other.left ||
          other.right <= box.left ||
          box.bottom <= other.top ||
          other.bottom <= box.top;
        expect(apart, `${PEOPLE[index]}: ${JSON.stringify([box, other])}`).toBe(true);
      }
    }
  });
}

test('on a phone, Survey is reached by the arrow, and its sign goes once Roux was heard (AC-HUB-001.6, 002.2)', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  // Everybody else was heard, so the arrow has its sign for her.
  await openHub(page, {
    ...AFTER_MISSION_1,
    conversationsRead: ['dietz', 'penrose'],
    briefingSeen: true,
  });
  await expect(newsOf(page, 'right')).toBeVisible();
  await expect(newsOf(page, 'left')).toHaveCount(0);
  expect(await inView(page, 'roux')).toBe(false);
  await page.getByTestId('hub-right').click();
  await expect.poll(() => inView(page, 'roux')).toBe(true);
  await expect(newsOf(page, 'right')).toHaveCount(0);

  // Leaving it early leaves the sign.
  await page.getByTestId('hub-roux').click();
  await page.getByTestId('conversation-leave').click();
  await expect(newsOf(page, 'roux')).toBeVisible();
  await page.getByTestId('hub-roux').click();
  await readToTheEnd(page);
  await expect(newsOf(page, 'roux')).toHaveCount(0);

  // After a reload it is as it was.
  await page.reload();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-roux')).toBeVisible();
  await expect(newsOf(page, 'roux')).toHaveCount(0);
});

test('the city is scrolled by a finger (AC-HUB-001.6)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Needs a touchscreen');
  await page.setViewportSize(PHONE);
  await openHub(page);
  const before = await scrolled(page);
  await drag(page, { x: 300, y: 500 }, { x: 100, y: 500 }, 0, 100);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(before + 100);
});

test('the city is dragged with the mouse, and what is in front moves faster (AC-HUB-001.6)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no mouse');
  await page.setViewportSize(PHONE);
  await openHub(page);
  const before = await scrolled(page);
  const front = async () => (await boxOf(page.locator('app-city-view svg.left'))).x;
  const frontBefore = await front();
  await page.mouse.move(300, 520);
  await page.mouse.down();
  await page.mouse.move(200, 520, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => scrolled(page)).toBeCloseTo(before + 100, 0);
  await expect.poll(front).toBeCloseTo(frontBefore - 150, 0);
  // Let go, it stays.
  await page.mouse.move(100, 520);
  expect(await scrolled(page)).toBeCloseTo(before + 100, 0);
});

test('the focus of the keyboard brings its place into view (AC-HUB-001.6)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await page.setViewportSize(PHONE);
  await openHub(page);
  await page.getByTestId('hub-leave').focus();
  // Safari passes over buttons with Tab, unless the player asks for them with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (const person of PEOPLE) {
    await page.keyboard.press(tab);
    const marker = page.getByTestId(`hub-${person}`);
    await expect(marker).toBeFocused();
    await expect
      .poll(async () => {
        const { x, width } = await boxOf(marker);
        return x >= 0 && x + width <= PHONE.width;
      })
      .toBe(true);
  }
});
