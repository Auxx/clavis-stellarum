import { expect, type Page, test } from '@playwright/test';
import { FOUNDATION_MAP } from '../src/game/map/foundation-map';
import { DIALOGUE } from '../src/game/story/dialogue';
import { type BuildingType, VALUES } from '../src/game/values';
import { press, screenPlaces, setDebugSections, startMission } from './helpers';

const MAP = { width: FOUNDATION_MAP.rows[0]?.length ?? 0, height: FOUNDATION_MAP.rows.length };
/** Where the mobile camp stands, and its camp centre after it. */
const CAMP = { x: 8.5, y: 23.5 };

/** The mission screen, through Angular's tools for debugging, which only a development build has. */
interface Screen {
  actions: { goTo(place: { x: number; y: number }): void };
}

/** Sends the camera to a place, and says where it is on the screen then. */
async function showPlace(page: Page, place: { x: number; y: number }) {
  await page.evaluate(({ x, y }) => {
    const { ng } = window as unknown as { ng: { getComponent(el: Element | null): Screen } };
    ng.getComponent(document.querySelector('app-mission-screen')).actions.goTo({ x, y });
  }, place);
  const at = await screenPlaces(page, MAP, place);
  return at(place.x, place.y);
}

/**
 * Constructs a building with its top-left tile at a place, once the camp centre is free for it. By
 * touch it appears in the middle of the screen, so the camera goes there before it is chosen.
 */
async function build(page: Page, isMobile: boolean, type: BuildingType, x: number, y: number) {
  const { width, height } = VALUES.buildings[type].size;
  const middle = { x: x + width / 2, y: y + height / 2 };
  const choice = page.getByTestId(`build-${type}`);
  const cancel = page.getByTestId('build-cancel');
  await expect(async () => {
    await press(page, isMobile, await showPlace(page, CAMP));
    await expect(choice).toBeEnabled({ timeout: 1_000 });
    await showPlace(page, middle);
    // The menu may close or move meanwhile, as the mission runs fast.
    if (isMobile) await choice.tap({ timeout: 1_000 });
    else await choice.click({ timeout: 1_000 });
    await expect(cancel).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  if (isMobile) await page.getByTestId('build-confirm').tap({ timeout: 10_000 });
  else await press(page, false, await showPlace(page, middle));
  await expect(cancel).toHaveCount(0);
}
test('mission 3 can be played to the end with taps (REQ-TUT-004)', async ({ page, isMobile }) => {
  test.setTimeout(240_000);
  // The size of a phone everywhere, which a browser without a graphics card also draws faster.
  await page.setViewportSize({ width: 412, height: 915 });
  await startMission(page, '/?scenario=foundation&debug');
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId('debug-speed-4').click();
  // Enough for turrets that hold the raid off without any orders.
  await page.getByTestId('debug-section-resources').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('debug-add-substrate').click();
  await setDebugSections(page, false);

  const goals = page.locator('app-goal-list');
  const texts = DIALOGUE.foundation.goals.map(({ text }) => text);
  await expect(goals).toContainText(texts[0] ?? '');
  await press(page, isMobile, await showPlace(page, CAMP));
  await page.getByTestId('deploy-start').click();
  await page.getByTestId('deploy-confirm').click();
  await expect(goals).toContainText(texts[1] ?? '');
  await build(page, isMobile, 'fuelPlant', 4, 18);
  await build(page, isMobile, 'substrateRefinery', 12, 21);
  await expect(goals).toContainText(texts[2] ?? '', { timeout: 30_000 });
  await build(page, isMobile, 'waterPump', 8, 15);
  await build(page, isMobile, 'barracks', 4, 25);
  await build(page, isMobile, 'fuelPlant', 4, 21);
  await expect(goals).toContainText(texts[3] ?? '');
  for (const [x, y] of [
    [16, 20],
    [16, 27],
    [17, 18],
    [17, 29],
    [14, 19],
    [14, 27],
  ] as const) {
    await build(page, isMobile, 'gunTurret', x, y);
  }
  await expect(goals).toContainText(texts[5] ?? '', { timeout: 60_000 });

  await expect(page.getByTestId('statement')).toBeVisible({ timeout: 180_000 });
  await expect(page.getByTestId('statement')).toContainText('Foundation');
});
