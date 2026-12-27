import { expect, test } from '@playwright/test';
import { boxOf, PHONE_SIZES, pictureOf } from './helpers';

test('Artwork shows everything with its name, on three kinds of ground, and leads back (REQ-APP-009)', async ({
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
  await expect(page.getByTestId('artwork-ground')).toHaveText('Show jungle');
  const moss = await pictureOf(page);
  expect(moss).not.toBe(sand);
  await page.getByTestId('artwork-ground').click();
  await expect(page.getByTestId('artwork-ground')).toHaveText('Show sand');
  expect(await pictureOf(page)).not.toBe(moss);
  await page.getByTestId('artwork-back').click();
  await expect(page.getByTestId('artwork')).toBeVisible();
});

test('the names of the artwork run into nothing when it opens, nor at its bottom (AC-APP-009.3)', async ({
  page,
}) => {
  for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await page.goto('/?test');
    await page.getByTestId('artwork').click();
    const names = page.locator('app-artwork-screen span');
    await expect(names.first()).toBeVisible();
    // Where the text itself is, because a long word can be a little wider than its place.
    const touching = await names.evaluateAll((all) => {
      const texts = all.map((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        return { name: name.textContent, box: range.getBoundingClientRect() };
      });
      return texts.flatMap((one, i) =>
        texts
          .slice(i + 1)
          .filter(
            ({ box }) =>
              one.box.left < box.right &&
              one.box.right > box.left &&
              one.box.top < box.bottom &&
              one.box.bottom > box.top,
          )
          .map((other) => `${one.name} and ${other.name}`),
      );
    });
    expect(touching, `${size.width} x ${size.height}`).toEqual([]);
    /** The names that a button lies over. */
    const covered = () =>
      page.locator('app-artwork-screen').evaluate((screen) => {
        const buttons = [...screen.querySelectorAll('button')].map((one) =>
          one.getBoundingClientRect(),
        );
        return [...screen.querySelectorAll('span')]
          .filter((name) => {
            const range = document.createRange();
            range.selectNodeContents(name);
            const text = range.getBoundingClientRect();
            return buttons.some(
              (button) =>
                text.left < button.right &&
                text.right > button.left &&
                text.top < button.bottom &&
                text.bottom > button.top,
            );
          })
          .map((name) => name.textContent);
      });
    if (size.width > size.height) {
      await expect(page.getByText('Pickup point')).toBeInViewport({ ratio: 1 });
      expect(await covered(), `${size.width} x ${size.height}`).toEqual([]);
    } else {
      await page.keyboard.down('ArrowDown');
      // The view stops at the bottom of the map.
      const last = page.getByText('Pickup point');
      let before = -1;
      await expect
        .poll(async () => {
          const { y } = await boxOf(last);
          const stopped = y === before && y < size.height;
          before = y;
          return stopped;
        })
        .toBe(true);
      await page.keyboard.up('ArrowDown');
      expect(await covered(), `${size.width} x ${size.height}`).toEqual([]);
    }
    for (const id of ['artwork-back', 'artwork-ground']) {
      const box = await boxOf(page.getByTestId(id));
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  }
});
