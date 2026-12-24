import { expect, type Page, test } from '@playwright/test';
import { FACTION_SHADES } from '../src/app/render/palette';
import { FIRST_INSTALMENT_MAP, RIDGE, RIG, RIG_SIDE } from '../src/game/map/first-instalment-map';
import {
  drag,
  hear,
  order,
  saidAt,
  setDebugSections,
  showPlace,
  startMission,
  viewportOf,
} from './helpers';

const MAP = {
  width: FIRST_INSTALMENT_MAP.rows[0]?.length ?? 0,
  height: FIRST_INSTALMENT_MAP.rows.length,
};
/** The middle of the shade of the wreck beside the rig. */
const SHADE = { x: 60, y: 27.5 };
/** What to look at to see the patrol by the rig, and not under the debug panel at the top right. */
const FIGHT = { x: RIG.x + 7, y: RIG.y - 7 };

async function setSpeed(page: Page, speed: 1 | 4) {
  await page.getByTestId('debug-section-speed').click();
  await page.getByTestId(`debug-speed-${speed}`).click();
  await setDebugSections(page, false);
}

/** Selects every unit of the player's on the screen, with a box over most of it. */
async function selectAll(page: Page, isMobile: boolean) {
  const { width, height } = viewportOf(page);
  const from = { x: 60, y: height * 0.15 };
  const to = { x: width - 10, y: height * 0.85 };
  if (isMobile) {
    await page.getByTestId('action-box').click();
    await drag(page, from, to);
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  }
  await expect(page.getByTestId('action-stop')).toBeVisible();
}

/** Where most of the enemy's colour is on the screen, as a player looks for it, or null. */
function findEnemy(page: Page): Promise<{ x: number; y: number } | null> {
  return page.locator('canvas').evaluate((el, colour) => {
    const canvas = el as HTMLCanvasElement;
    const copy = document.createElement('canvas');
    [copy.width, copy.height] = [canvas.clientWidth, canvas.clientHeight];
    const context = copy.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no context');
    context.drawImage(canvas, 0, 0, copy.width, copy.height);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    const wanted = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
    /** For each square of the size of a tile, how many points have it, and the sum of their places. */
    const squares = new Map<string, { count: number; x: number; y: number }>();
    for (let i = 0; i < data.length; i += 4) {
      if (wanted.some((value, part) => Math.abs((data[i + part] ?? 0) - value) > 12)) continue;
      const x = (i / 4) % copy.width;
      const y = Math.floor(i / 4 / copy.width);
      const key = `${Math.floor(x / 40)} ${Math.floor(y / 40)}`;
      const square = squares.get(key) ?? { count: 0, x: 0, y: 0 };
      squares.set(key, { count: square.count + 1, x: square.x + x, y: square.y + y });
    }
    const [most] = [...squares.values()].sort((a, b) => b.count - a.count);
    return most && most.count > 20 ? { x: most.x / most.count, y: most.y / most.count } : null;
  }, FACTION_SHADES.red[1]);
}

test('mission 2 can be played to the end with taps (REQ-TUT-003)', async ({ page, isMobile }) => {
  // WebKit without a graphics card runs it at about half the speed: 4 minutes, and more in CI.
  test.setTimeout(480_000);
  // The size of a phone everywhere, which a browser without a graphics card also draws faster.
  await page.setViewportSize({ width: 412, height: 915 });
  await startMission(page, '/?scenario=first-instalment&debug');
  await setSpeed(page, 4);
  const said = (when: string) => saidAt('firstInstalment', when);
  const send = async (place: { x: number; y: number }) =>
    order(page, isMobile, await showPlace(page, MAP, place));

  // Everyone goes to the rig, which the bot repairs without an order.
  await showPlace(page, MAP, { x: 9, y: 21 });
  await selectAll(page, isMobile);
  await send(RIG_SIDE);
  await hear(page, said('depositFound'));
  await hear(page, said('rigRepaired'));

  // Into the shade for the flare, and back once it is over.
  await hear(page, said('readingHalfway'));
  await send(SHADE);
  const flare = page.getByText(/Flare (in|now)/);
  await expect(flare.first()).toBeVisible();
  await expect(flare).toHaveCount(0, { timeout: 120_000 });
  await send(RIG_SIDE);

  await hear(page, said('readingDone'));
  await hear(page, said('patrolSeen'));
  await setSpeed(page, 1);
  await showPlace(page, MAP, RIG);
  await selectAll(page, isMobile);
  await showPlace(page, MAP, FIGHT);
  await expect(async () => {
    const enemy = await findEnemy(page);
    if (enemy) await order(page, isMobile, enemy);
    await hear(page, said('patrolDefeated'), 3000);
  }).toPass({ timeout: 90_000 });

  await setSpeed(page, 4);
  await selectAll(page, isMobile);
  await send(RIDGE);
  await hear(page, said('ridgeReached'));
  await expect(page.getByTestId('statement')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('result-outcome')).toHaveCount(0);
  await page.getByTestId('statement-done').click();
  await expect(page.locator('canvas')).toHaveCount(0);
});
