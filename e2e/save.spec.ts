import { expect, type Page, test } from '@playwright/test';
import { SAVE_VERSION, writeSave } from '../src/app/campaign/save';
import {
  AFTER_MISSION_1,
  AFTER_MISSION_2,
  openWithSave,
  readToTheEnd,
  startCampaign,
  storedSave,
  winMission,
} from './helpers';

/** Talks to somebody in the hub to the end, which saves (AC-SAV-001.1). */
async function talkTo(page: Page, person: 'dietz' | 'penrose' | 'roux') {
  await page.getByTestId(`hub-${person}`).click();
  await readToTheEnd(page);
}

const readBy = (...people: string[]) =>
  writeSave({ ...AFTER_MISSION_1, conversationsRead: people as never[] });

test('has one save, and the last one takes its place (AC-SAV-001.1, 001.3)', async ({ page }) => {
  await openWithSave(page, writeSave(AFTER_MISSION_1));
  await page.getByTestId('continue').click();
  await talkTo(page, 'dietz');
  await expect.poll(() => storedSave(page)).toEqual(readBy('dietz'));
  await talkTo(page, 'roux');
  await expect.poll(() => storedSave(page)).toEqual(readBy('dietz', 'roux'));
});

test('a conversation that is left before its end is not saved (AC-SAV-001.1)', async ({ page }) => {
  await openWithSave(page, writeSave(AFTER_MISSION_1));
  await page.getByTestId('continue').click();
  await page.getByTestId('hub-dietz').click();
  await page.getByTestId('conversation-next').click();
  await page.getByTestId('conversation-leave').click();
  await talkTo(page, 'roux');
  await expect.poll(() => storedSave(page)).toEqual(readBy('roux'));
});

for (const [name, data] of [
  ['broken data', { version: 1, nextMission: 'nowhere' }],
  ['a newer version', { version: SAVE_VERSION + 1, somethingNew: true }],
] as const) {
  test(`tells that it can't read ${name}, and replaces it only after asking (AC-SAV-001.6)`, async ({
    page,
  }) => {
    await openWithSave(page, data);
    await expect(page.getByTestId('save-unreadable')).toBeVisible();
    await expect(page.getByTestId('continue')).toHaveCount(0);
    await page.getByTestId('new-campaign').click();
    await page.getByTestId('new-cancel').click();
    await page.getByTestId('new-campaign').click();
    await page.getByTestId('new-confirm').click();
    await readToTheEnd(page);
    await expect(page.getByTestId('goal-start')).toBeVisible();
    expect(await storedSave(page)).toEqual(data);
    await winMission(page);
    await expect.poll(() => storedSave(page)).toEqual(writeSave(AFTER_MISSION_1));
  });
}

test('goes on in memory when the browser refuses, and says so once (AC-SAV-001.5)', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // On the prototype, because WebKit forgets what is set on `indexedDB` itself once it has
    // collected garbage.
    IDBFactory.prototype.open = () => {
      throw new DOMException('Refused', 'SecurityError');
    };
  });
  await page.goto('/');
  await startCampaign(page);
  const message = page.getByRole('dialog', { name: 'Not saved' });
  await expect(message).toHaveCount(0);
  await winMission(page);
  await expect(message).toContainText('Your browser refused to save.');
  await message.getByRole('button', { name: 'OK' }).click();
  await expect(message).toHaveCount(0);

  await page.getByTestId('statement-done').click();
  await talkTo(page, 'dietz');
  await page.getByTestId('hub-leave').click();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-dietz')).toBeVisible();
  await expect(message).toHaveCount(0);
});

test('lets the tab that saves last win, and neither breaks', async ({ context, page }) => {
  await openWithSave(page, writeSave(AFTER_MISSION_1));
  const other = await context.newPage();
  await other.goto('/');
  for (const tab of [page, other]) await tab.getByTestId('continue').click();

  await talkTo(page, 'dietz');
  await expect.poll(() => storedSave(page)).toEqual(readBy('dietz'));
  await talkTo(other, 'roux');
  await expect.poll(() => storedSave(other)).toEqual(readBy('roux'));

  // The start screen offers what is saved now.
  await storedSave(page, { data: writeSave(AFTER_MISSION_2) });
  await page.getByTestId('hub-leave').click();
  await page.getByTestId('continue').click();
  await page.getByTestId('hub-penrose').click();
  await expect(page.locator('#conversation-text')).toContainText('Two rocket squads');
});
