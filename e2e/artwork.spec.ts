import { expect, test } from '@playwright/test';
import { boxOf, PHONE_SIZES, pictureOf } from './helpers';

test('Artwork shows everything with its name, on two kinds of ground, and leads back (REQ-APP-009)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await expect(page.getByTestId('artwork')).toHaveCount(0);

  await page.goto('/?test');
  await page.getByTestId('artwork').click();
  await expect(page.getByText('Rifle infantry')).toBeInViewport();
  const sand = await pictureOf(page);
  await page.getByTestId('artwork-ground').click();
  await expect(page.getByTestId('artwork-ground')).toHaveText('Show sand');
  expect(await pictureOf(page)).not.toBe(sand);
  await page.getByTestId('artwork-back').click();
  await expect(page.getByTestId('artwork')).toBeVisible();
});

test('the names of the artwork do not run into each other when it opens (AC-APP-009.3)', async ({
  page,
}) => {
  for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await page.goto('/?test');
    await page.getByTestId('artwork').click();
    const names = page.locator('app-artwork-screen span');
    await expect(names.first()).toBeVisible();
    // The width of the text itself, which can be more than that of its place.
    const wide = await names.evaluateAll((all) =>
      all.filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent),
    );
    expect(wide, `${size.width} x ${size.height}`).toEqual([]);
    for (const id of ['artwork-back', 'artwork-ground']) {
      const box = await boxOf(page.getByTestId(id));
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  }
});
