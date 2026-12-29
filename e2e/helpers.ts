import { expect, type Locator, type Page } from '@playwright/test';
import { type CampaignSave, NEW_SAVE, writeSave } from '../src/app/campaign/save';
import type { NextMission } from '../src/app/hub/next-mission';
import { TICK_RATE } from '../src/game/clock';
import { firstStateOf } from '../src/game/campaign/play-test-state';
import type { HubBuilding } from '../src/game/campaign/visit';
import type { MissionResult } from '../src/game/mission-result';
import { SCENARIOS } from '../src/game/scenarios/scenario';
import type { StoryMission } from '../src/game/story/dialogue';
import { statementOf } from '../src/game/story/statement';
import { VALUES } from '../src/game/values';
import { SETTLE_MS } from '../src/app/hud/settle';

const WON: MissionResult = {
  outcome: 'won',
  ticks: 5 * 60 * TICK_RATE,
  flares: 2,
  unitsLost: 0,
  enemiesDestroyed: 0,
};

/** The element's box, failing the test if it has none. */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element has no box');
  return box;
}

export function viewportOf(page: Page) {
  const size = page.viewportSize();
  if (!size) throw new Error('The page has no viewport size');
  return size;
}

/**
 * The zoom a mission starts with, in CSS pixels per tile (AC-MAP-002.4). Like the game, it goes by
 * the shorter side of the viewport. Not the game's constants, so that the tests notice if those
 * change.
 */
export function startZoom(page: Page) {
  const { width, height } = viewportOf(page);
  return Math.min(width, height) < 600 ? 40 : 44;
}

export function zoomOf(page: Page) {
  return page.evaluate(() => window.visualViewport?.scale);
}

/** Spreads two fingers with real touch input. Chromium only. */
export async function pinchOut(page: Page) {
  const { width, height } = viewportOf(page);
  const cdp = await page.context().newCDPSession(page);
  const fingers = (gap: number) => [
    { x: width / 2 - gap, y: height / 4, id: 0 },
    { x: width / 2 + gap, y: height / 4, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(20) });
  for (let gap = 30; gap <= 150; gap += 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(gap) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/**
 * Drags one finger with real touch input, after holding it still, and lets it rest before it
 * lifts if asked to: a finger lifted while it moves is a flick to the browser, which then
 * takes the next tap to stop it and makes no click of it. Chromium only.
 */
export async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  holdMs = 0,
  restMs = 0,
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  if (holdMs > 0) await page.waitForTimeout(holdMs);
  for (const part of [0.25, 0.5, 0.75, 1]) {
    const point = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  }
  if (restMs > 0) await page.waitForTimeout(restMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** Pretends the screen has a notch and system bars. Chromium only. */
export async function setSafeAreaInsets(
  page: Page,
  insets: { top: number; right: number; bottom: number; left: number },
) {
  const cdp = await page.context().newCDPSession(page);
  // Not detached: the override ends with the session.
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
}

/** What the mission or the artwork is drawn on. The minimap has canvases of its own. */
export const missionCanvas = (page: Page) =>
  page.locator(':is(app-mission-screen, app-artwork-screen) > canvas');

/** The picture on the canvas, once any change made before has been drawn. */
export const pictureOf = (page: Page) =>
  missionCanvas(page).evaluate(async (el) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return (el as HTMLCanvasElement).toDataURL();
  });

/**
 * Begins to watch the picture around a place on the screen, in every frame, and returns what
 * waits until it has changed. For what shows only for a moment, such as the mark of an order,
 * which a slow browser can draw and fade between two calls of `pictureOf`.
 */
export async function watchPicture(page: Page, place: { x: number; y: number }) {
  const watch = await missionCanvas(page).evaluateHandle((el, { x, y }) => {
    const canvas = el as HTMLCanvasElement;
    const ratio = canvas.width / canvas.clientWidth;
    const size = Math.round(32 * ratio);
    const copy = document.createElement('canvas');
    copy.width = copy.height = size;
    const context = copy.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no context');
    const read = () => {
      const [left, top] = [Math.round(x * ratio - size / 2), Math.round(y * ratio - size / 2)];
      context.drawImage(canvas, left, top, size, size, 0, 0, size, size);
      return context.getImageData(0, 0, size, size).data.join();
    };
    const before = read();
    const state = { changed: false };
    const look = () => {
      state.changed ||= read() !== before;
      if (!state.changed) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    return state;
  }, place);
  return () => expect.poll(() => watch.evaluate(({ changed }) => changed)).toBe(true);
}

/** Opens the list of missions and play tests, which only `?test` offers (REQ-APP-008). */
export async function openPlayTests(page: Page, { debug = false } = {}) {
  await page.goto(debug ? '/?test&debug' : '/?test');
  await page.getByTestId('practice-battle').click();
}

/**
 * Starts a mission or a development scenario from the list, by its name. It runs at once, with what
 * its dialog opens with if it has one (REQ-APP-010).
 */
export async function startMission(page: Page, scenario = 'test-mission', { debug = false } = {}) {
  await openPlayTests(page, { debug });
  await page.getByTestId(`play-${scenario}`).click();
  const mission = SCENARIOS[scenario];
  if (mission && firstStateOf(mission)) await page.getByTestId('choice-confirm').click();
  await expect(missionCanvas(page)).toBeVisible();
}

/** The smallest and the largest phone, in both orientations (AC-APP-003.2). */
export const PHONE_SIZES = [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
  { width: 640, height: 360 },
  { width: 915, height: 412 },
];

/** The size of the buildings scenario's map, in tiles. */
const BUILDINGS_MAP = { width: 33, height: 21 };

/**
 * Takes the camera home in the buildings scenario, and says where a place on its map is on the
 * screen after that. The home is blue's finished camp centre, with its middle at (2.5, 2.5).
 */
export async function goHome(page: Page) {
  await page.getByTestId('action-home').click();
  return screenPlaces(page, BUILDINGS_MAP, { x: 2.5, y: 2.5 });
}

/**
 * Says where a place on a map is on the screen, both in tiles and pixels, while the camera is at
 * the zoom a mission starts with and was sent to `target`.
 */
export async function screenPlaces(
  page: Page,
  map: { width: number; height: number },
  target: { x: number; y: number },
) {
  const { width, height } = viewportOf(page);
  // The bar covers the top, with the goals that are a part of it on a phone held upright, and the
  // map is not drawn under it for good.
  const bar = (await page.locator('.right-side').boundingBox())?.y ?? 0;
  // The start zoom, but never so far out that the map no longer reaches an edge of the screen.
  const zoom = Math.max(startZoom(page), Math.min(width / map.width, (height - bar) / map.height));
  // The camera stops at the map's edge, and centres a map that is smaller than the screen.
  const centre = (wanted: number, screen: number, size: number) => {
    const half = screen / zoom / 2;
    return 2 * half >= size ? size / 2 : Math.min(Math.max(wanted, half), size - half);
  };
  const x = centre(target.x, width, map.width);
  const lower = bar / 2 / zoom;
  const y = centre(target.y + lower, height - bar, map.height) - lower;
  return (column: number, row: number) => ({
    x: width / 2 + (column - x) * zoom,
    y: height / 2 + (row - y) * zoom,
  });
}

/** Opens or closes every section of the debug panel. Open, it covers part of a small map. */
export async function setDebugSections(page: Page, open: boolean) {
  for (const heading of await page.locator('app-debug-overlay h2 button').all()) {
    if ((await heading.getAttribute('aria-expanded')) !== String(open)) await heading.click();
    await expect(heading).toHaveAttribute('aria-expanded', String(open));
  }
}

/**
 * Sends notifications to the player, as no enemy attacks and no flare comes within a test. Goes
 * through Angular's tools for debugging, which only a development build has.
 */
export async function postNotices(
  page: Page,
  ...notices: {
    urgency: 'alert' | 'warning' | 'info';
    who?: string;
    title?: string;
    text: string;
    more?: object;
    place?: object;
  }[]
) {
  await page.evaluate((all) => {
    const { ng } = window as unknown as {
      ng: { getComponent(el: Element | null): { notifications: { post(notice: object): void } } };
    };
    const screen = ng.getComponent(document.querySelector('app-mission-screen'));
    for (const notice of all) screen.notifications.post(notice);
  }, notices);
  await slidIn(page);
}

/** Waits until nothing slides out of the top bar any more. */
export async function slidIn(page: Page) {
  await page.waitForFunction(
    () => !document.getAnimations().some((animation) => animation.playState === 'running'),
  );
}

/** Taps or clicks a place on the screen. */
export async function press(page: Page, isMobile: boolean, place: { x: number; y: number }) {
  if (isMobile) await page.touchscreen.tap(place.x, place.y);
  else await page.mouse.click(place.x, place.y);
}

/** Takes every unit out of the queue of the selected building, last one first. */
export async function emptyQueue(page: Page) {
  const queued = page.getByTestId(/^queued-\d+$/);
  await expect(queued.first()).toBeVisible();
  // The mission runs on, so a unit can also leave the queue by being finished.
  for (let left = await queued.count(); left > 0; left = await queued.count()) {
    await queued.last().click();
    await expect.poll(() => queued.count()).toBeLessThan(left);
  }
}

/** The bills of the first missions, from the balance that a campaign opens with. */
const FIRST_BILL = billOf('arrivalFee', VALUES.statements.openingBalance);
const SECOND_BILL = billOf('firstInstalment', FIRST_BILL.newBalance);
const THIRD_BILL = billOf('foundation', SECOND_BILL.newBalance);
const FOURTH_BILL = billOf('hotEdge', THIRD_BILL.newBalance);

function billOf(mission: StoryMission, oldBalance: number) {
  return statementOf(mission, oldBalance, WON);
}

/** The save of a player who has just won mission 1, mission 2, and mission 3. */
export const AFTER_MISSION_1: CampaignSave = {
  ...NEW_SAVE,
  statements: [FIRST_BILL],
};
export const AFTER_MISSION_2: CampaignSave = {
  ...NEW_SAVE,
  statements: [FIRST_BILL, SECOND_BILL],
};
export const AFTER_MISSION_3: CampaignSave = {
  ...NEW_SAVE,
  statements: [FIRST_BILL, SECOND_BILL, THIRD_BILL],
};
/** The next choice is Collateral, or the harder version of The dark edge. */
export const AFTER_MISSION_4: CampaignSave = {
  ...NEW_SAVE,
  statements: [...AFTER_MISSION_3.statements, FOURTH_BILL],
  turnedDown: 'darkEdge',
};
/** Mission 6 with an informant: beside Run on the bank, and beside the harder Collateral. */
const WITH_INFORMANT = { ...NEW_SAVE, buildings: ['bar'], upgrades: ['bar'] } as const;
export const AFTER_COLLATERAL: CampaignSave = {
  ...WITH_INFORMANT,
  statements: [...AFTER_MISSION_4.statements, billOf('collateral', FOURTH_BILL.newBalance)],
};
export const AFTER_BOTH_EDGES: CampaignSave = {
  ...WITH_INFORMANT,
  statements: [...AFTER_MISSION_4.statements, billOf('darkEdge', FOURTH_BILL.newBalance)],
  turnedDown: 'collateral',
};

/** Run on the bank was turned down for mission 6, so the upgraded clinic is damaged. */
export const AFTER_MISSION_6: CampaignSave = {
  ...NEW_SAVE,
  statements: [
    ...AFTER_COLLATERAL.statements,
    billOf('hostileTakeover', AFTER_COLLATERAL.statements.at(-1)?.newBalance ?? 0),
  ],
  turnedDown: 'runOnTheBank',
  buildings: ['clinic', 'market'],
  upgrades: ['clinic'],
  damaged: ['clinic'],
};

/**
 * Puts something in the place of the save, or reads what is there, without the game's help.
 * The game must have opened the database before, which makes it.
 */
export function storedSave(page: Page, put?: { data: unknown }): Promise<unknown> {
  return page.evaluate(
    (put) =>
      new Promise((resolve, reject) => {
        const opening = indexedDB.open('clavis-stellarum');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const database = opening.result;
          const transaction = database.transaction('save', put ? 'readwrite' : 'readonly');
          const store = transaction.objectStore('save');
          const request = put ? store.put(put.data, 'campaign') : store.get('campaign');
          transaction.oncomplete = () => {
            database.close();
            resolve(request.result);
          };
          transaction.onabort = () => reject(transaction.error);
        };
      }),
    put,
  );
}

/** Opens the start screen of a player who has this save. */
export async function openWithSave(page: Page, data: unknown) {
  await page.goto('/');
  // The choices are there once the game has opened the database.
  await expect(page.getByTestId('new-campaign')).toBeVisible();
  await storedSave(page, { data });
  await page.reload();
  await expect(page.getByTestId('new-campaign')).toBeVisible();
}

/** A file to import, with this in it. */
export const saveFile = (text: string) => ({
  name: 'save.json',
  mimeType: 'application/json',
  buffer: Buffer.from(text),
});

/**
 * Opens the hub of a player who has this save, and who has closed the hint about installing the game.
 * Playwright's WebKit is Safari to the game, so it would show there and make the city smaller.
 */
export async function openHub(
  page: Page,
  save: CampaignSave = AFTER_MISSION_1,
  { installHint = false } = {},
) {
  if (!installHint) {
    await page.addInitScript(() => localStorage.setItem('clavis-stellarum.install-hint', 'closed'));
  }
  await openWithSave(page, writeSave(save));
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-dietz')).toBeVisible();
}

/** What there is in the city: finished buildings, what this visit builds, upgrades and damage. */
interface City {
  buildings: readonly HubBuilding[];
  building?: HubBuilding | null;
  upgrades?: readonly HubBuilding[];
  upgrade?: HubBuilding | null;
  damaged?: readonly HubBuilding[];
  rebuild?: HubBuilding | null;
}

/**
 * Puts buildings in the city, also as no save can have them yet, such as all four or damaged ones.
 * Goes through Angular's tools for debugging, which only a development build has.
 */
export async function setBuildings(page: Page, city: City) {
  await page.evaluate(
    ({
      building = null,
      upgrade = null,
      rebuild = null,
      buildings,
      upgrades = [],
      damaged = [],
    }) => {
      const { ng } = window as unknown as {
        ng: {
          getComponent(el: Element | null): {
            campaign: {
              progress: { update(change: (now: { visit: object }) => object): void };
            };
          };
          applyChanges(component: object): void;
        };
      };
      const app = ng.getComponent(document.querySelector('app-root'));
      app.campaign.progress.update((now) => ({
        ...now,
        buildings,
        upgrades,
        damaged,
        visit: { ...now.visit, building, upgrade, rebuild },
      }));
      ng.applyChanges(app);
    },
    city,
  );
}

/**
 * Puts missions on offer in the hub, also those that aren't in the game yet. Goes through Angular's
 * tools for debugging, which only a development build has.
 */
export async function offerMissions(page: Page, missions: readonly NextMission[]) {
  await page.evaluate((missions) => {
    const { ng } = window as unknown as {
      ng: {
        getComponent(el: Element | null): { nextMissions: () => readonly object[] };
        applyChanges(component: object): void;
      };
    };
    const app = ng.getComponent(document.querySelector('app-root'));
    app.nextMissions = () => missions;
    ng.applyChanges(app);
  }, missions);
}

/** Goes through a conversation to its end. */
export async function readToTheEnd(page: Page) {
  const next = page.getByTestId('conversation-next');
  const [, lines] = (await page.getByTestId('conversation-count').innerText()).split(' of ');
  for (let line = Number(lines); line > 0; line--) await next.click();
  await expect(next).toHaveCount(0);
}

/** From the start screen into mission 1 of a new campaign, which waits behind its goal. */
export async function startCampaign(page: Page) {
  await page.getByTestId('new-campaign').click();
  await readToTheEnd(page);
  await expect(page.getByTestId('goal-start')).toBeVisible();
}

/**
 * Wins the story mission that is played, which takes too long to play to its end. Goes through
 * Angular's tools for debugging, which only a development build has.
 */
export async function winMission(page: Page) {
  await page.evaluate((result) => {
    const { ng } = window as unknown as {
      ng: { getComponent(el: Element | null): { end(result: MissionResult): void } };
    };
    ng.getComponent(document.querySelector('app-mission-screen')).end(result);
  }, WON);
  await expect(page.getByTestId('statement')).toBeVisible();
}

/** Waits as long as a question ignores presses, as a player takes longer to read it (AC-APP-003.7). */
export async function readQuestion(page: Page) {
  await page.waitForTimeout(SETTLE_MS);
}
