import { expect, test } from '@playwright/test';
import { OVERCHARGE } from '../src/game/scenarios/overcharge';
import { SHIELDS } from '../src/game/scenarios/shields';
import { boxOf, PHONE_SIZES, press, screenPlaces, startMission, viewportOf } from './helpers';

/**
 * The middle of blue's camp centre, which "Show camp" goes to, and of a full bank. With a shield
 * carrier the panel says more (AC-UNT-017.5).
 */
const PLACES = [
  { scenario: OVERCHARGE, home: { x: 6.5, y: 11.5 }, bank: { x: 11, y: 13 }, shields: 0 },
  { scenario: SHIELDS, home: { x: 4.5, y: 19.5 }, bank: { x: 9, y: 19 }, shields: 1 },
];

for (const { scenario, home, bank, shields, size } of PLACES.flatMap((place) =>
  PHONE_SIZES.map((size) => ({ ...place, size })),
)) {
  test(`the panel of a capacitor bank fits ${size.width} × ${size.height} and starts an overcharge in ${scenario.name} (AC-APP-003.2, AC-BLD-008.4)`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The small screens are phones');
    await page.setViewportSize(size);
    await startMission(page, scenario.name);
    const { rows } = scenario.map;
    const map = { width: rows[0]?.length ?? 0, height: rows.length };
    await page.getByTestId('action-home').click();
    const at = await screenPlaces(page, map, home);
    const start = page.getByTestId('overcharge');
    await expect(async () => {
      await press(page, isMobile, at(bank.x, bank.y));
      await expect(start).toBeVisible({ timeout: 500 });
    }).toPass();
    await expect(page.getByTestId('bank-charge')).toHaveText('100% full');
    await expect(page.getByTestId('bank-shields')).toHaveCount(shields);

    const { width, height } = viewportOf(page);
    const panel = page.locator('app-bank-panel section');
    // Once it has slid in.
    await expect.poll(async () => (await boxOf(panel)).x).toBeGreaterThanOrEqual(0);
    const box = await boxOf(panel);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    const button = await boxOf(start);
    // A box can come out a hair below a whole pixel.
    expect(Math.round(button.height)).toBeGreaterThanOrEqual(44);
    expect(Math.round(button.width)).toBeGreaterThanOrEqual(44);

    await start.click();
    await expect(start).toBeDisabled();
    await expect(page.getByTestId('bank-state')).toContainText('Overcharging');
    await page.getByTestId('action-clear').click();
    await expect(page.locator('app-notification-area')).toContainText('Overcharge,');
  });
}
