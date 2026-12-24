import { expect, type Page, test } from '@playwright/test';
import {
  ARRIVAL_FEE_MAP,
  BEACON,
  PICKUP_POINT,
  ROVER,
  SURVEY_TEAM,
} from '../src/game/map/arrival-fee-map';
import { DIALOGUE } from '../src/game/story/dialogue';
import { press, screenPlaces, setDebugSections, startMission } from './helpers';

const MAP = { width: ARRIVAL_FEE_MAP.rows[0]?.length ?? 0, height: ARRIVAL_FEE_MAP.rows.length };

/** What is said when something happens in the mission. */
function saidAt(when: string): string {
  const entry = DIALOGUE.arrivalFee.radio.find((one) => one.when === when);
  if (!entry?.lines[0]) throw new Error(`Nothing is said at ${when}`);
  return entry.lines[0].text;
}

/** The mission screen, through Angular's tools for debugging, which only a development build has. */
interface Screen {
  actions: { goTo(place: { x: number; y: number }): void };
  notifications: {
    current(): { id: number; urgency: string; text: string }[];
    withdraw(id: number): void;
  };
}

/** Sends the camera to a place, as pressing a notification does, and says where it is then. */
async function showPlace(page: Page, place: { x: number; y: number }) {
  await page.evaluate(({ x, y }) => {
    const { ng } = window as unknown as { ng: { getComponent(el: Element | null): Screen } };
    ng.getComponent(document.querySelector('app-mission-screen')).actions.goTo({ x, y });
  }, place);
  const at = await screenPlaces(page, MAP, place);
  return at(place.x, place.y);
}

/** Orders the selected units to a place: with a tap, or the right button of a mouse. */
async function orderTo(page: Page, isMobile: boolean, place: { x: number; y: number }) {
  const { x, y } = await showPlace(page, place);
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y, { button: 'right' });
}

/**
 * Waits for a radio message. Each one is taken away as soon as it is there, as if the player read
 * at once, so that the messages keep up with a mission that runs four times as fast.
 */
async function hear(page: Page, text: string) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const { ng } = window as unknown as { ng: { getComponent(el: Element | null): Screen } };
          const { notifications } = ng.getComponent(document.querySelector('app-mission-screen'));
          const messages = notifications.current().filter(({ urgency }) => urgency === 'info');
          for (const { id } of messages) notifications.withdraw(id);
          return messages.map((message) => message.text);
        }),
      { timeout: 60_000, intervals: [50] },
    )
    .toContain(text);
}

test('mission 1 can be played to the end with taps (REQ-TUT-002)', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  // The size of a phone everywhere, which a browser without a graphics card also draws faster.
  await page.setViewportSize({ width: 412, height: 915 });
  await startMission(page, '/?scenario=arrival-fee&debug');
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId('debug-speed-4').click();
  await setDebugSections(page, false);

  // The scout vehicle goes ahead alone, as Dietz says. It stands beside the start.
  await press(page, isMobile, await showPlace(page, { x: 9.5, y: 25.5 }));
  await expect(page.getByTestId('action-stop')).toBeVisible();
  await orderTo(page, isMobile, BEACON);
  await hear(page, saidAt('beaconReached'));
  await orderTo(page, isMobile, ROVER);
  await hear(page, saidAt('roverSeen'));
  await orderTo(page, isMobile, SURVEY_TEAM);
  await hear(page, saidAt('teamFound'));
  await orderTo(page, isMobile, PICKUP_POINT);
  await hear(page, saidAt('recorderDelivered'));

  await expect(page.getByTestId('statement')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('statement-old')).toContainText('96,400');
  await expect(page.getByTestId('statement-lost')).toHaveText('0');
  await expect(page.getByTestId('result-outcome')).toHaveCount(0);
  await page.getByTestId('statement-done').click();
  await expect(page.locator('canvas')).toHaveCount(0);
});
