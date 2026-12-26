import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { SAVE_VERSION, writeSave } from '../src/app/campaign/save';
import {
  AFTER_MISSION_1,
  AFTER_MISSION_2,
  openWithSave,
  readToTheEnd,
  saveFile,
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

test('moves a campaign to an empty browser in a file (REQ-SAV-003)', async ({ browser, page }) => {
  await openWithSave(page, writeSave(AFTER_MISSION_2));
  await page.getByTestId('continue').click();
  await page.getByTestId('hub-settings').click();
  const downloading = page.waitForEvent('download');
  await page.getByTestId('save-export').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^clavis-stellarum-\d{4}-\d\d-\d\d\.json$/);
  const text = await readFile(await download.path(), 'utf8');
  expect(JSON.parse(text)).toEqual(writeSave(AFTER_MISSION_2));

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto('/');
  await other.getByTestId('settings').click();
  await expect(other.getByTestId('save-import')).toBeVisible();
  await expect(other.getByTestId('save-export')).toHaveCount(0);
  const choosing = other.waitForEvent('filechooser');
  await other.getByTestId('save-import').click();
  await (await choosing).setFiles(saveFile(text));
  await expect(other.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  await expect.poll(() => storedSave(other)).toEqual(writeSave(AFTER_MISSION_2));
  await other.getByTestId('continue').click();
  await other.getByTestId('hub-penrose').click();
  await expect(other.locator('#conversation-text')).toContainText('Two rocket squads');
  await context.close();
});

test('asks before an import replaces a save, and refuses a wrong file (AC-SAV-003.4, 003.5)', async ({
  page,
}) => {
  await openWithSave(page, writeSave(AFTER_MISSION_1));
  await page.getByTestId('continue').click();
  await page.getByTestId('hub-settings').click();
  const choose = async (text: string) => {
    const choosing = page.waitForEvent('filechooser');
    await page.getByTestId('save-import').click();
    await (await choosing).setFiles(saveFile(text));
  };
  // The same file twice in a row.
  for (let i = 0; i < 2; i++) {
    await choose(JSON.stringify(writeSave(AFTER_MISSION_2)));
    await page.getByTestId('import-cancel').click();
  }
  await choose('Dear diary');
  await expect(page.getByTestId('import-refused')).toBeVisible();
  expect(await storedSave(page)).toEqual(writeSave(AFTER_MISSION_1));

  await choose(JSON.stringify(writeSave(AFTER_MISSION_2)));
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('continue')).toBeVisible();
  await expect.poll(() => storedSave(page)).toEqual(writeSave(AFTER_MISSION_2));
});
