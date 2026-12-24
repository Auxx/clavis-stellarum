import { expect, test } from '@playwright/test';
import {
  ARRIVAL_FEE_MAP,
  BEACON,
  PICKUP_POINT,
  ROVER,
  SURVEY_TEAM,
} from '../src/game/map/arrival-fee-map';
import { hear, order, press, saidAt, setDebugSections, showPlace, startMission } from './helpers';

const MAP = { width: ARRIVAL_FEE_MAP.rows[0]?.length ?? 0, height: ARRIVAL_FEE_MAP.rows.length };

test('mission 1 can be played to the end with taps (REQ-TUT-002)', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  // The size of a phone everywhere, which a browser without a graphics card also draws faster.
  await page.setViewportSize({ width: 412, height: 915 });
  await startMission(page, '/?scenario=arrival-fee&debug');
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId('debug-speed-4').click();
  await setDebugSections(page, false);

  // The scout vehicle goes ahead alone, as Dietz says. It stands beside the start.
  await press(page, isMobile, await showPlace(page, MAP, { x: 9.5, y: 25.5 }));
  await expect(page.getByTestId('action-stop')).toBeVisible();
  await order(page, isMobile, await showPlace(page, MAP, BEACON));
  await hear(page, saidAt('arrivalFee', 'beaconReached'));
  await order(page, isMobile, await showPlace(page, MAP, ROVER));
  await hear(page, saidAt('arrivalFee', 'roverSeen'));
  await order(page, isMobile, await showPlace(page, MAP, SURVEY_TEAM));
  await hear(page, saidAt('arrivalFee', 'teamFound'));
  await order(page, isMobile, await showPlace(page, MAP, PICKUP_POINT));
  await hear(page, saidAt('arrivalFee', 'recorderDelivered'));

  await expect(page.getByTestId('statement')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('statement-old')).toContainText('96,400');
  await expect(page.getByTestId('statement-lost')).toHaveText('0');
  await expect(page.getByTestId('result-outcome')).toHaveCount(0);
  await page.getByTestId('statement-done').click();
  await expect(page.locator('canvas')).toHaveCount(0);
});
