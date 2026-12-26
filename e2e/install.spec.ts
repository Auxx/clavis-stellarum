import { expect, type Page, test } from '@playwright/test';
import { openHub, PHONE_SIZES } from './helpers';

/** The browser offers to install the game before anything of it shows (REQ-OFF-003). */
function offerEarly(page: Page) {
  return page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const offer = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(offer, {
        prompt: () => {
          document.title = 'asked';
          return Promise.resolve();
        },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      window.dispatchEvent(offer);
    });
  });
}

test('the hub suggests to install the game once, and the settings do it (AC-OFF-003.2, 003.3)', async ({
  page,
}) => {
  await offerEarly(page);
  await openHub(page, undefined, { installHint: true });
  await page.getByTestId('install-settings').click();
  await expect(page.getByTestId('install-hint')).toHaveCount(0);
  await page.getByTestId('install').click();
  await expect(page).toHaveTitle('asked');
  await expect(page.getByTestId('install')).toHaveCount(0);
  await page.getByTestId('choice-confirm').click();
  await expect(page.getByTestId('hub-settings')).toBeFocused();

  // The browser offers it again, but the hub doesn't.
  await page.reload();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-next')).toBeVisible();
  await expect(page.getByTestId('install-hint')).toHaveCount(0);
  await page.getByTestId('hub-settings').click();
  await expect(page.getByTestId('install')).toBeVisible();
});

test('the hint fits on phones and covers nothing (AC-OFF-003.3)', async ({ page }) => {
  await offerEarly(page);
  await openHub(page, undefined, { installHint: true });
  for (const size of PHONE_SIZES) {
    await page.setViewportSize(size);
    for (const id of ['install-close', 'install-settings', 'hub-leave', 'hub-next']) {
      // Pressed in the middle, it is what is on top there.
      await page.getByTestId(id).click({ trial: true });
    }
    const box = await page.getByTestId('install-close').boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});
