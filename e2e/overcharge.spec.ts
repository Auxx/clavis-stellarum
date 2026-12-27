import { expect, test } from '@playwright/test';
import { OVERCHARGE } from '../src/game/scenarios/overcharge';
import { boxOf, PHONE_SIZES, press, screenPlaces, startMission, viewportOf } from './helpers';

/** The size of the map and the middle of blue's camp centre, which "Show camp" goes to. */
const MAP = { width: OVERCHARGE.map.rows[0]?.length ?? 0, height: OVERCHARGE.map.rows.length };
const HOME = { x: 6.5, y: 11.5 };
/** The middle of a full bank. */
const BANK = { x: 11, y: 13 };

for (const size of PHONE_SIZES) {
  test(`the panel of a capacitor bank fits ${size.width} × ${size.height} and starts an overcharge (AC-APP-003.2, AC-BLD-008.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The small screens are phones');
    await page.setViewportSize(size);
    await startMission(page, 'overcharge');
    await page.getByTestId('action-home').click();
    const at = await screenPlaces(page, MAP, HOME);
    const start = page.getByTestId('overcharge');
    await expect(async () => {
      await press(page, isMobile, at(BANK.x, BANK.y));
      await expect(start).toBeVisible({ timeout: 500 });
    }).toPass();
    await expect(page.getByTestId('bank-charge')).toHaveText('100% full');

    const { width, height } = viewportOf(page);
    const panel = page.locator('app-bank-panel section');
    // Once it has slid in.
    await expect.poll(async () => (await boxOf(panel)).x).toBeGreaterThanOrEqual(0);
    const box = await boxOf(panel);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    const button = await boxOf(start);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.width).toBeGreaterThanOrEqual(44);

    await start.click();
    await expect(start).toBeDisabled();
    await expect(page.getByTestId('bank-state')).toContainText('Overcharging');
    await page.getByTestId('action-clear').click();
    await expect(page.locator('app-notification-area')).toContainText('Overcharge,');
  });
}
