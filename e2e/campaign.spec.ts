import { expect, test } from '@playwright/test';
import { writeSave } from '../src/app/campaign/save';
import {
  AFTER_MISSION_1,
  AFTER_MISSION_2,
  boxOf,
  openWithSave,
  readQuestion,
  PHONE_SIZES,
  readToTheEnd,
  startCampaign,
  startMission,
  storedSave,
  viewportOf,
  winMission,
} from './helpers';

test('a new campaign leads to the hub, and Continue back to it (REQ-STO-001, AC-SAV-002.2)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('continue')).toHaveCount(0);
  await startCampaign(page);
  const goal = page.locator('app-mission-goal');
  await expect(goal).toContainText('Arrival fee');
  await expect(goal).toContainText('Reach the survey beacon');
  await page.getByTestId('goal-start').click();
  await expect(page.getByTestId('pause-toggle')).toHaveText('Pause');

  await winMission(page);
  // Saved already, before the player goes on (AC-SAV-001.1).
  await expect.poll(() => storedSave(page)).toEqual(writeSave(AFTER_MISSION_1));
  await page.getByTestId('statement-done').click();
  await expect(page.getByTestId('hub-dietz')).toBeVisible();

  await page.reload();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-dietz')).toBeVisible();
});

test('leaving mission 1 leads to its briefing, which then can be passed over (AC-STO-001.3, 001.4)', async ({
  page,
}) => {
  await page.goto('/');
  await startCampaign(page);
  await page.getByTestId('goal-start').click();
  await page.getByTestId('pause-toggle').click();
  await page.getByTestId('pause-leave').click();
  await readQuestion(page);
  await page.getByTestId('pause-confirm').click();
  await expect(page.getByRole('heading', { name: 'Arrival fee' })).toBeVisible();
  await page.getByTestId('briefing-start').click();
  await expect(page.getByTestId('goal-start')).toBeVisible();
});

test('closing the page during a mission leaves the save as it was (AC-SAV-001.4, 002.3)', async ({
  page,
}) => {
  const before = writeSave(AFTER_MISSION_2);
  await openWithSave(page, before);
  await page.getByTestId('new-campaign').click();
  await page.getByTestId('new-confirm').click();
  await readToTheEnd(page);
  await page.getByTestId('goal-start').click();
  await page.reload();
  await expect(page.getByTestId('continue')).toBeVisible();
  expect(await storedSave(page)).toEqual(before);
});

test('the practice battle never changes the save (AC-SAV-002.4)', async ({ page }) => {
  const before = writeSave(AFTER_MISSION_2);
  await openWithSave(page, before);
  // A mission of the campaign, played on its own, which could.
  await startMission(page, 'arrival-fee');
  await winMission(page);
  await page.getByTestId('statement-done').click();
  await expect(page.getByTestId('continue')).toBeVisible();
  expect(await storedSave(page)).toEqual(before);
});

test('the keyboard is enough to get into mission 1', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await page.goto('/');
  await page.getByTestId('new-campaign').focus();
  await page.keyboard.press('Enter');
  const count = page.getByTestId('conversation-count');
  await expect(count).toContainText('1 of');
  const lines = Number((await count.innerText()).split(' of ')[1]);
  for (let line = 0; line < lines; line++) await page.keyboard.press('Enter');
  await expect(page.getByTestId('goal-start')).toBeFocused();
});

for (const { width, height } of PHONE_SIZES) {
  test(`every button of the hub and the start screen can be reached at ${width} × ${height} (AC-APP-003.2, 003.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The narrow and low screens are phones');
    await page.setViewportSize({ width, height });
    await openWithSave(page, writeSave(AFTER_MISSION_1));
    const expectReachable = async () => {
      const size = viewportOf(page);
      for (const button of await page.locator('main button').all()) {
        await button.scrollIntoViewIfNeeded();
        const box = await boxOf(button);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      }
    };
    await expectReachable();
    await page.getByTestId('continue').click();
    await expect(page.getByTestId('hub-dietz')).toBeVisible();
    await expectReachable();
  });
}
