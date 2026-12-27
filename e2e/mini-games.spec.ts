import { expect, type Page, test } from '@playwright/test';
import type { CampaignSave } from '../src/app/campaign/save';
import type { MiniGame } from '../src/game/campaign/visit';
import { createSupplyHack, isInReach, openNode } from '../src/game/puzzles/supply-hack';
import {
  AFTER_COLLATERAL,
  AFTER_MISSION_3,
  boxOf,
  openHub,
  PHONE_SIZES,
  setBuildings,
} from './helpers';

const PHONE = { width: 360, height: 640 };
/** What `Math.random` gives in these tests, and the seed that the hub makes of it. */
const CHANCE = 0.5;
const SEED = Math.floor(CHANCE * 2 ** 32);

/** Opens the hub with the same puzzles each time. */
async function openWithSeed(page: Page, save: CampaignSave = AFTER_MISSION_3) {
  await page.addInitScript((chance) => (Math.random = () => chance), CHANCE);
  await openHub(page, save);
}

async function start(page: Page, game: MiniGame) {
  await page.getByTestId('visit-game').click();
  await page.getByTestId(`game-${game}`).click();
  await page.getByTestId('choice-confirm').click();
  await page.getByTestId('choice-confirm').click();
  await expect(page.locator('app-game-screen')).toBeVisible();
}

test('a supply hack is lost, and there is no second attempt after a reload (AC-HUB-008.2, 008.4)', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openWithSeed(page);
  const button = page.getByTestId('visit-game');
  await expect(button.getByTestId('to-do')).toBeVisible();
  await button.click();
  await expect(page.getByTestId('game-boost')).toContainText('25%');
  await page.getByTestId('choice-confirm').click();

  const hack = createSupplyHack(SEED);
  while (hack.outcome === 'playing') {
    const reach = hack.open.flatMap((_, node) => (isInReach(hack, node) ? [node] : []));
    const node = reach.find((at) => hack.traps[at]) ?? reach[0] ?? -1;
    openNode(hack, node);
    await page.getByTestId(`node-${node}`).click();
  }
  expect(hack.outcome).toBe('lost');
  await expect(page.getByTestId('game-result')).toContainText('Alarm raised');
  await page.getByTestId('game-close').click();
  await expect(button).toContainText('No boost');

  await page.reload();
  await page.getByTestId('continue').click();
  await expect(button).toContainText('No boost');
  await expect(button.getByTestId('to-do')).toHaveCount(0);
  await button.click();
  await expect(page.getByRole('dialog')).toContainText('used your attempt for this visit');
  await page.getByTestId('choice-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('closing the page during a game uses the attempt (AC-HUB-008.4)', async ({ page }) => {
  await openWithSeed(page);
  await page.getByTestId('visit-game').click();
  await page.getByTestId('choice-confirm').click();
  await expect(page.getByTestId('hack-hits')).toBeVisible();
  await page.reload();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('visit-game')).toContainText('No boost');
});

/** The save from before a mission with each size of the puzzles, and the tiles of each game. */
const SIZES = {
  small: { save: AFTER_MISSION_3, tiles: { supplyHack: 30, implantTuning: 4, gridRerouting: 20 } },
  medium: {
    save: AFTER_COLLATERAL,
    tiles: { supplyHack: 42, implantTuning: 6, gridRerouting: 30 },
  },
};

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  for (const [puzzle, { save, tiles: counts }] of Object.entries(SIZES)) {
    for (const game of Object.keys(counts) as MiniGame[]) {
      test(`all of ${puzzle} ${game} is in sight at ${size.width} × ${size.height}, with tiles to press (AC-HUB-005.5, 008.1, 008.5)`, async ({
        page,
      }) => {
        await page.setViewportSize(size);
        await openWithSeed(page, save);
        await setBuildings(page, { buildings: ['clinic', 'workshop'] });
        await start(page, game);
        const allInSight = async () => {
          const tiles = page.locator('app-game-screen .tiles button');
          await expect(tiles).toHaveCount(counts[game]);
          const boxes = await tiles.evaluateAll((all) =>
            all.map((el) => {
              const { left, top, right, bottom } = el.getBoundingClientRect();
              return { left, top, right, bottom };
            }),
          );
          for (const box of boxes) {
            expect(box.right - box.left).toBeGreaterThanOrEqual(44);
            expect(box.bottom - box.top).toBeGreaterThanOrEqual(44);
            expect(box.left).toBeGreaterThanOrEqual(0);
            expect(box.right).toBeLessThanOrEqual(size.width);
          }
          const board = {
            left: Math.min(...boxes.map(({ left }) => left)),
            top: Math.min(...boxes.map(({ top }) => top)),
            right: Math.max(...boxes.map(({ right }) => right)),
            bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
          };
          expect(board.top).toBeGreaterThanOrEqual(0);
          expect(board.bottom).toBeLessThanOrEqual(size.height);
          // What came of it isn't cut off by the buttons.
          const end = page.locator('app-game-screen .end');
          if ((await end.count()) > 0) {
            const { y, height } = await boxOf(end);
            const footer = await boxOf(page.locator('app-game-screen footer'));
            expect(y + height).toBeLessThanOrEqual(footer.y);
          }
          // Nothing lies on the board or outside the screen.
          const rest = 'h2, .info, .tools, .end, footer .button, footer p';
          for (const part of await page.locator('app-game-screen').locator(rest).all()) {
            const { x, y, width, height } = await boxOf(part);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x + width).toBeLessThanOrEqual(size.width);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y + height).toBeLessThanOrEqual(size.height);
            const apart =
              x >= board.right ||
              x + width <= board.left ||
              y >= board.bottom ||
              y + height <= board.top;
            expect(apart, await part.innerText()).toBe(true);
          }
        };
        await allInSight();
        await page.getByTestId('game-give-up').click();
        // It moves the board up.
        await expect(page.getByTestId('game-stay')).toBeVisible();
        await allInSight();
        await page.getByTestId('game-stay').click();
        // The end, without playing to it. Only a development build has these tools.
        await page.evaluate(() => {
          interface Hack {
            hack(): { outcome: string };
            moves: { update(change: (moves: number) => number): void };
          }
          const { ng } = window as unknown as {
            ng: {
              getComponent(el: Element | null): { end(won: boolean): void };
              applyChanges(component: object): void;
            };
          };
          // The button to mark traps goes at the end.
          const element = document.querySelector('app-supply-hack');
          if (element) {
            const game = ng.getComponent(element) as unknown as Hack;
            game.hack().outcome = 'won';
            game.moves.update((moves) => moves + 1);
          }
          const screen = ng.getComponent(document.querySelector('app-game-screen'));
          screen.end(true);
          ng.applyChanges(screen);
        });
        await expect(page.getByTestId('game-close')).toBeVisible();
        await allInSight();
      });
    }
  }
}

test('the board of grid rerouting is covered while the page has no focus (AC-HUB-008.7)', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openWithSeed(page);
  await setBuildings(page, { buildings: ['workshop'] });
  await start(page, 'gridRerouting');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const cover = page.getByTestId('grid-cover');
  await expect(cover).toBeVisible();
  // Nothing of the board is left to see.
  const [over, tiles] = [await boxOf(cover), await boxOf(page.locator('.tiles'))];
  expect(over.x).toBeLessThanOrEqual(tiles.x);
  expect(over.y).toBeLessThanOrEqual(tiles.y);
  expect(over.x + over.width).toBeGreaterThanOrEqual(tiles.x + tiles.width);
  expect(over.y + over.height).toBeGreaterThanOrEqual(tiles.y + tiles.height);
  const seconds = await page.getByTestId('grid-seconds').innerText();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('grid-seconds')).toHaveText(seconds);
  await page.getByTestId('grid-continue').click();
  await expect(cover).toHaveCount(0);
  await expect(page.getByTestId('grid-seconds')).not.toHaveText(seconds);
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`tiles turn at once only for who asks for less motion: ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await openWithSeed(page);
    await setBuildings(page, { buildings: ['workshop'] });
    await start(page, 'gridRerouting');
    const duration = await page
      .locator('app-grid-rerouting g')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duration).toBe(reducedMotion === 'reduce' ? '0s' : '0.15s');
  });
}

test('the keyboard is enough to start a game, play and leave it (AC-HUB-005.5, 008.4)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openWithSeed(page);
  const button = page.getByTestId('visit-game');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByTestId('choice-confirm')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Supply hack' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('node-5')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('game-stay')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('node-5')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('game-stay')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button).toBeFocused();
});
