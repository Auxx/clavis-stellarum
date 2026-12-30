import { expect, type Page, test } from '@playwright/test';
import type { NextMission } from '../src/app/hub/next-mission';
import { forcesOf } from '../src/game/campaign/forces';
import type { CampaignMission } from '../src/game/campaign/missions';
import { HOSTILE_TAKEOVER } from '../src/game/scenarios/hostile-takeover';
import type { Scenario } from '../src/game/scenarios/scenario';
import { DIALOGUE } from '../src/game/story/dialogue';
import {
  AFTER_BOTH_EDGES,
  AFTER_COLLATERAL,
  AFTER_MISSION_1,
  AFTER_MISSION_2,
  AFTER_MISSION_3,
  AFTER_MISSION_4,
  AFTER_MISSION_6,
  boxOf,
  drag,
  offerMissions,
  openHub,
  PHONE_SIZES,
  readToTheEnd,
  setBuildings,
  viewportOf,
} from './helpers';

const PEOPLE = ['dietz', 'penrose', 'brandt', 'roux'];
const PHONE = { width: 360, height: 640 };

const newsOf = (page: Page, id: string) => page.getByTestId(`hub-${id}`).getByTestId('news');
const scrolled = (page: Page) => page.getByTestId('hub-pan').evaluate((pan) => pan.scrollLeft);

/** Whether a marker's label is on the screen, with its sign. */
async function inView(page: Page, person: string) {
  const { x, width } = await boxOf(page.getByTestId(`hub-${person}`));
  return x >= 0 && x + width + 10 <= viewportOf(page).width;
}

for (const size of [
  PHONE,
  { width: 640, height: 360 },
  { width: 915, height: 412 },
  // Just too high for the labels of a low screen, where the places are closest.
  { width: 1000, height: 612 },
  { width: 600, height: 609 },
  { width: 1440, height: 900 },
  // So wide that the top of the city is cut off.
  { width: 2560, height: 400 },
]) {
  test(`no label covers another or is cut off at ${size.width} × ${size.height} (AC-HUB-002.5)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    // With both buttons of the next mission, which take the most room.
    await openHub(page, { ...AFTER_MISSION_1, briefingsSeen: ['firstInstalment'] });
    const bar = await boxOf(page.locator('app-hub-screen .bar'));
    const next = await boxOf(page.getByTestId('hub-next'));
    const pan = page.getByTestId('hub-pan');
    const offset = await pan.evaluate((el) => el.scrollLeft);
    const { width } = await boxOf(page.locator('app-city-view'));
    const boxes = [];
    for (const person of PEOPLE) {
      const label = await boxOf(page.getByTestId(`hub-${person}`));
      // With the sign of news, which sticks out by 10 pixels at the top and on the right.
      boxes.push({
        left: label.x,
        top: label.y - 10,
        right: label.x + label.width + 10,
        bottom: label.y + label.height,
      });
    }
    for (const [index, box] of boxes.entries()) {
      expect(box.left + offset).toBeGreaterThanOrEqual(0);
      expect(box.right + offset).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(bar.y + bar.height);
      // Above the buttons at the bottom, wherever the city is scrolled to.
      expect(box.bottom).toBeLessThanOrEqual(next.y);
      for (const other of boxes.slice(index + 1)) {
        const apart =
          box.right <= other.left ||
          other.right <= box.left ||
          box.bottom <= other.top ||
          other.bottom <= box.top;
        expect(apart, `${PEOPLE[index]}: ${JSON.stringify([box, other])}`).toBe(true);
      }
    }
  });
}

test('on a phone, Survey is reached by the arrow, and its sign goes once Roux was heard (AC-HUB-001.6, 002.2)', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  // Everybody else was heard, so the arrow has its sign for her.
  await openHub(page, {
    ...AFTER_MISSION_1,
    conversationsRead: ['dietz', 'penrose'],
    briefingsSeen: ['firstInstalment'],
  });
  await expect(newsOf(page, 'right')).toBeVisible();
  await expect(newsOf(page, 'left')).toHaveCount(0);
  expect(await inView(page, 'roux')).toBe(false);
  await page.getByTestId('hub-right').click();
  await expect.poll(() => inView(page, 'roux')).toBe(true);
  await expect(newsOf(page, 'right')).toHaveCount(0);

  // Leaving it early leaves the sign.
  await page.getByTestId('hub-roux').click();
  await page.getByTestId('conversation-leave').click();
  await expect(newsOf(page, 'roux')).toBeVisible();
  await page.getByTestId('hub-roux').click();
  await readToTheEnd(page);
  await expect(newsOf(page, 'roux')).toHaveCount(0);

  // After a reload it is as it was.
  await page.reload();
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('hub-roux')).toBeVisible();
  await expect(newsOf(page, 'roux')).toHaveCount(0);
});

test('the city is scrolled by a finger (AC-HUB-001.6)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Needs a touchscreen');
  await page.setViewportSize(PHONE);
  await openHub(page);
  const before = await scrolled(page);
  await drag(page, { x: 300, y: 500 }, { x: 100, y: 500 }, 0, 100);
  await expect.poll(() => scrolled(page)).toBeGreaterThan(before + 100);
});

test('the city is dragged with the mouse, and what is in front moves faster (AC-HUB-001.6)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no mouse');
  await page.setViewportSize(PHONE);
  await openHub(page);
  const before = await scrolled(page);
  const front = async () => (await boxOf(page.locator('app-city-view svg.left'))).x;
  const frontBefore = await front();
  await page.mouse.move(300, 520);
  await page.mouse.down();
  await page.mouse.move(200, 520, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => scrolled(page)).toBeCloseTo(before + 100, 0);
  await expect.poll(front).toBeCloseTo(frontBefore - 150, 0);
  // Let go, it stays.
  await page.mouse.move(100, 520);
  expect(await scrolled(page)).toBeCloseTo(before + 100, 0);
});

test('the focus of the keyboard brings its place into view (AC-HUB-001.6)', async ({
  page,
  isMobile,
  browserName,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await page.setViewportSize(PHONE);
  await openHub(page);
  await page.getByTestId('hub-leave').focus();
  // Safari passes over buttons with Tab, unless the player asks for them with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (const person of PEOPLE) {
    await page.keyboard.press(tab);
    const marker = page.getByTestId(`hub-${person}`);
    await expect(marker).toBeFocused();
    await expect
      .poll(async () => {
        const { x, width } = await boxOf(marker);
        return x >= 0 && x + width <= PHONE.width;
      })
      .toBe(true);
  }
});

test('the keyboard keeps its place on an arrow at the end of the city (AC-HUB-001.3)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(PHONE);
  await openHub(page);
  const right = page.getByTestId('hub-right');
  await right.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(right).toHaveAttribute('aria-disabled', 'true');
  await expect(right).toBeFocused();
});

test('research and a building are chosen, and still there after a reload (REQ-HUB-006, 007)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(PHONE);
  await openHub(page, AFTER_MISSION_3);
  const research = page.getByTestId('visit-research');
  const build = page.getByTestId('visit-build');
  await expect(research.getByTestId('to-do')).toBeVisible();
  await research.click();
  await page.getByTestId('research-strongerWalls').click();
  await page.getByTestId('choice-confirm').click();
  await expect(research).toContainText('Stronger walls');
  await expect(page.getByTestId('hub-workshop')).toHaveCount(0);
  await build.click();
  await page.getByTestId('build-workshop').click();
  await page.getByTestId('choice-confirm').click();
  // The view goes to its place.
  await expect.poll(() => inView(page, 'workshop')).toBe(true);

  await page.reload();
  await page.getByTestId('continue').click();
  await expect(research).toContainText('Stronger walls');
  await expect(research.getByTestId('to-do')).toHaveCount(0);
  await expect(build).toContainText('Workshop');
  // It can be changed, from its marker too (AC-HUB-005.4).
  await page.getByTestId('hub-workshop').click();
  await expect(page.getByTestId('build-workshop')).toHaveAttribute('aria-pressed', 'true');
});

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  test(`the buttons of a choice stay in sight, and all of it can be reached at ${size.width} × ${size.height} (AC-HUB-005.5)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openHub(page, AFTER_MISSION_3);
    for (const [choice, last] of [
      ['research', 'research-strongerWalls'],
      ['build', 'build-bar'],
    ] as const) {
      await page.getByTestId(`visit-${choice}`).click();
      const seen = async (id: string) => {
        const box = await boxOf(page.getByTestId(id));
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.height).toBeGreaterThanOrEqual(44);
        return { top: box.y, bottom: box.y + box.height };
      };
      const cancel = await seen('choice-cancel');
      expect((await seen('choice-confirm')).bottom).toBeLessThanOrEqual(size.height);
      expect(cancel.bottom).toBeLessThanOrEqual(size.height);
      // Its lower end comes out above them.
      await page.getByTestId('choice-body').evaluate((body) => (body.scrollTop = 10_000));
      expect((await seen(last)).bottom).toBeLessThanOrEqual(cancel.top);
      await page.getByTestId('choice-cancel').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
}

test('an upgrade is chosen, and the bar is visited (REQ-HUB-010, 011)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(PHONE);
  await openHub(page, { ...AFTER_MISSION_4, buildings: ['bar'] });
  const build = page.getByTestId('visit-build');
  await build.click();
  // Three new buildings and an upgrade, the last of which is reached by scrolling.
  await expect(page.locator('app-choice-card')).toHaveCount(4);
  await page.getByTestId('build-bar').click();
  await page.getByTestId('choice-confirm').click();
  await expect(build).toContainText('Bar upgrade');
  await expect.poll(() => inView(page, 'bar')).toBe(true);

  await page.getByTestId('hub-bar').click();
  await expect(page.getByTestId('conversation-speaker')).toContainText('Jonna Vik');
  await readToTheEnd(page);
  await page.reload();
  await page.getByTestId('continue').click();
  await expect(build).toContainText('Bar upgrade');
  await expect(newsOf(page, 'bar')).toHaveCount(0);
});

test('a damaged building is rebuilt, which can be changed until the next mission (REQ-HUB-013)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(PHONE);
  await openHub(page, AFTER_MISSION_6);
  const build = page.getByTestId('visit-build');
  const clinic = page.getByTestId('hub-clinic');
  // A layer that isn't needed has no size.
  const smoke = page.locator('canvas[data-layer="smoke-clinic"]');
  await expect(smoke).not.toHaveJSProperty('width', 0);
  await expect(clinic).toContainText('Damaged');
  await build.click();
  // Before the new buildings and the upgrade.
  await expect(page.locator('app-choice-card').first()).toContainText('Rebuild, with its upgrade');
  await page.getByTestId('build-clinic').click();
  await page.getByTestId('choice-confirm').click();
  await expect(build).toContainText('Clinic rebuild');
  await expect.poll(() => inView(page, 'clinic')).toBe(true);
  await expect(smoke).toHaveJSProperty('width', 0);

  await page.reload();
  await page.getByTestId('continue').click();
  await expect(clinic).toContainText('Being rebuilt');
  await page.getByTestId('hub-penrose').click();
  await expect(page.getByTestId('conversation-text')).toContainText('Somebody signed!');
  await page.getByTestId('conversation-leave').click();
  await clinic.click();
  await expect(page.getByTestId('build-clinic')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('build-bar').click();
  await page.getByTestId('choice-confirm').click();
  await expect(build).toContainText('Bar');
  await expect(clinic).toContainText('Damaged');
});

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  test(`build mode with every kind of card can be read and used at ${size.width} × ${size.height} (AC-HUB-013.1, 013.4)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openHub(page, AFTER_MISSION_6);
    await setBuildings(page, {
      buildings: ['clinic', 'market', 'workshop'],
      upgrades: ['clinic'],
      damaged: ['clinic', 'market'],
    });
    await page.getByTestId('visit-build').click();
    await expect(page.locator('app-choice-card .kind')).toHaveText([
      'Rebuild, with its upgrade',
      'Rebuild',
      'New building',
      'Upgrade',
    ]);
    const body = page.getByTestId('choice-body');
    const frame = await boxOf(body);
    const confirm = page.getByTestId('choice-confirm');
    const button = await boxOf(confirm);
    expect(button.y + button.height).toBeLessThanOrEqual(size.height);
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const id of ['clinic', 'market', 'bar', 'workshop']) {
      const card = page.getByTestId(`build-${id}`);
      for (const part of await card.locator('.kind, b, .gain').all()) {
        await part.evaluate((el) => el.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
        const { x, y, width, height } = await boxOf(part);
        expect(x).toBeGreaterThanOrEqual(frame.x);
        expect(x + width).toBeLessThanOrEqual(frame.x + frame.width);
        expect(y).toBeGreaterThanOrEqual(frame.y - 1);
        expect(y + height).toBeLessThanOrEqual(frame.y + frame.height + 1);
      }
      await card.locator('.gain').last().click();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(confirm).toBeEnabled();
  });
}

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  test(`both missions of a choice can be reached at ${size.width} × ${size.height} (AC-HUB-009.1, AC-HUB-001.3)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    // With one briefing heard, which adds a button, and the research whose name is too long for a
    // narrow screen.
    const visit = {
      ...AFTER_MISSION_4.visit,
      research: 'strongerWalls',
      building: 'market',
    } as const;
    await openHub(page, { ...AFTER_MISSION_4, visit, briefingsSeen: ['collateral'] });
    await expect(page.getByTestId('hub-next')).toHaveText('Choose a mission');
    // One row, so that the buttons of the visit leave the marker of the market free.
    // It is out of sight on a narrow screen until the city is scrolled there.
    const point = page.getByTestId('hub-market').locator('.point');
    await point.evaluate((el) => el.scrollIntoView({ inline: 'center', behavior: 'instant' }));
    const market = await boxOf(point);
    expect(market.x).toBeGreaterThan(0);
    expect(market.x + market.width).toBeLessThan(size.width);
    for (const button of await page.locator('app-hub-screen .controls button').all()) {
      const { x, y, width, height } = await boxOf(button);
      const apart =
        x >= market.x + market.width ||
        x + width <= market.x ||
        y >= market.y + market.height ||
        y + height <= market.y;
      expect(apart, `${await button.innerText()} is on the market's point`).toBe(true);
    }

    await page.getByTestId('hub-next').click();
    const body = page.getByTestId('choice-body');
    const card = page.getByTestId('mission-darkEdge');
    await page.getByTestId('mission-collateral').click();
    const buttons = [];
    for (const id of ['choice-cancel', 'choice-other', 'choice-confirm']) {
      const button = page.getByTestId(id);
      const box = await boxOf(button);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      expect(box.height).toBeGreaterThanOrEqual(44);
      // No word is cut off.
      expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      buttons.push(box.y);
    }
    // Nothing of the map is cut off: neither the player's city, nor where the way ends.
    for (const mission of ['collateral', 'darkEdge']) {
      const map = page.getByTestId(`mission-${mission}`).locator('app-belt-map');
      const frame = await boxOf(map);
      for (const part of ['[data-held="city"]', 'circle.way']) {
        const { x, y, width, height } = await boxOf(map.locator(part));
        expect(x).toBeGreaterThanOrEqual(frame.x);
        expect(y).toBeGreaterThanOrEqual(frame.y);
        expect(x + width).toBeLessThanOrEqual(frame.x + frame.width);
        expect(y + height).toBeLessThanOrEqual(frame.y + frame.height);
      }
    }
    await body.evaluate((el) => (el.scrollTop = 10_000));
    const box = await boxOf(card);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(Math.min(...buttons));
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

/** Checks that all of these cards can be read and picked in the open choice of a mission. */
async function expectReadableCards(page: Page, missions: readonly CampaignMission[]) {
  const body = page.getByTestId('choice-body');
  const frame = await boxOf(body);
  const confirm = page.getByTestId('choice-confirm');
  const button = await boxOf(confirm);
  expect(button.y + button.height).toBeLessThanOrEqual(viewportOf(page).height);
  for (const mission of missions) {
    const card = page.getByTestId(`mission-${mission}`);
    // Each part of the card can be brought into view, and none is cut off at its side.
    for (const part of await card.locator('b, .goal, .expect, .notable, [data-row]').all()) {
      await part.evaluate((el) => el.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
      const { x, y, width, height } = await boxOf(part);
      expect(x).toBeGreaterThanOrEqual(frame.x);
      expect(x + width).toBeLessThanOrEqual(frame.x + frame.width);
      expect(y).toBeGreaterThanOrEqual(frame.y - 1);
      expect(y + height).toBeLessThanOrEqual(frame.y + frame.height + 1);
      expect(await part.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    // Picked where its text ends, without going back to the top.
    await card.locator('[data-row]').last().click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(confirm).toBeEnabled();
    // The way in its map is all there, on phones too, where the map is flatter.
    const map = card.locator('app-belt-map');
    const picture = await boxOf(map);
    for (const way of await map.locator('.way').all()) {
      // Firefox gives a line that is drawn a box larger than what it draws. So the shape without
      // its line, and half of that on each side.
      const { top, bottom } = await way.evaluate((el: SVGGraphicsElement) => {
        const { y, height } = el.getBBox();
        const half = parseFloat(getComputedStyle(el).strokeWidth) / 2;
        const { d: scale = 1, f: from = 0 } = el.getScreenCTM() ?? {};
        return { top: (y - half) * scale + from, bottom: (y + height + half) * scale + from };
      });
      expect(top).toBeGreaterThanOrEqual(picture.y);
      expect(bottom).toBeLessThanOrEqual(picture.y + picture.height);
    }
  }
}

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  test(`the choice of mission 6 can be read and made, with the informant, at ${size.width} × ${size.height} (AC-HUB-011.4, AC-HUB-001.3)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [save, missions] of [
      [AFTER_COLLATERAL, ['hostileTakeover', 'runOnTheBank']],
      [AFTER_BOTH_EDGES, ['hostileTakeover', 'collateral']],
    ] as const) {
      await openHub(page, save);
      await page.getByTestId('hub-next').click();
      await expectReadableCards(page, missions);
    }
  });
}

/** What is sent by a mission that the game doesn't have yet, with as many kinds as any will have. */
const SENT = {
  rifleInfantry: 0,
  rocketInfantry: 2,
  mainTank: 2,
  augmentedTrooper: 4,
  tamedBeast: 5,
  chimera: 1,
} as const;
/** A card with everything that the informant can know of such a mission. */
const later = (
  mission: CampaignMission,
  harder: boolean,
  sends: NonNullable<Scenario['sends']>,
  more: Partial<Scenario> = {},
): NextMission => ({
  mission,
  harder,
  name: DIALOGUE.hostileTakeover.name,
  briefing: DIALOGUE.hostileTakeover.briefing,
  seen: true,
  forces: forcesOf({
    ...HOSTILE_TAKEOVER,
    ...more,
    sends: { raid: SENT, waves: [SENT], ...sends },
  }),
});
/** Hostile takeover's camp with what only the city of mission 9 has. */
const CITY_BUILDINGS: Scenario['buildings'] = [
  ...(HOSTILE_TAKEOVER.buildings ?? []),
  { type: 'headOffice', faction: 'green', dx: 0, dy: 0 },
  { type: 'radar', faction: 'green', dx: 0, dy: 0 },
];
const LATER_CHOICES = [
  [
    later('runOnTheBank', true, { takeBack: SENT }),
    later('assetRecovery', true, { forGroup: SENT }),
  ],
  [
    later('bigStrike', false, { drained: { attacks: [SENT, SENT, SENT, SENT], drawsPacks: true } }),
    later(
      'shortSupply',
      false,
      { raidShrinks: true },
      {
        units: [...HOSTILE_TAKEOVER.units, { type: 'harvester', faction: 'green', dx: 0, dy: 0 }],
        buildings: [
          ...(HOSTILE_TAKEOVER.buildings ?? []),
          { type: 'substrateRefinery', faction: 'green', dx: 0, dy: 0 },
        ],
      },
    ),
  ],
  // Mission 9, with a row for everything there, and more than either of them sends.
  [
    later(
      'shockTreatment',
      false,
      { greatFlares: { before: SENT, each: SENT } },
      { flaresHurtUnits: true, radarCallsGuards: 'green', buildings: CITY_BUILDINGS },
    ),
    later(
      'throughTheGardens',
      false,
      { gardenPacks: [[5], [6], [5, 5]] },
      { radarCallsGuards: 'green', buildings: CITY_BUILDINGS },
    ),
  ],
] as const;

for (const size of [...PHONE_SIZES, { width: 1440, height: 900 }]) {
  test(`the choices of missions 7 to 9 can be read and made at ${size.width} × ${size.height} (AC-HUB-009.5 to 009.8, AC-HUB-011.4)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await openHub(page, AFTER_COLLATERAL);
    await setBuildings(page, { buildings: ['clinic', 'bar'], damaged: ['clinic'] });
    for (const offered of LATER_CHOICES) {
      await offerMissions(page, offered);
      await page.getByTestId('hub-next').click();
      const missions = offered.map(({ mission }) => mission);
      await expectReadableCards(page, missions);
      const cost = page.getByTestId('mission-cost');
      if (missions.includes('runOnTheBank')) {
        await expect(cost).toContainText('the bar will be damaged');
      } else {
        await expect(cost).toHaveCount(0);
      }
      await page.getByTestId('choice-cancel').click();
    }
  });
}

test('a mission is picked and started with the keyboard alone (REQ-HUB-009, AC-HUB-005.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  const visit = {
    ...AFTER_MISSION_3.visit,
    building: 'market',
    research: 'strongerWalls',
  } as const;
  await openHub(page, { ...AFTER_MISSION_3, visit });
  const open = page.getByTestId('hub-next');
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  // Tab passes over it until then.
  const confirm = page.getByTestId('choice-confirm');
  await expect(confirm).toBeEnabled();
  // Past the other card and Back.
  for (let press = 0; press < 3; press++) await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('conversation-text')).toBeVisible();
  // Back to the choice, with the mission still picked, and from there to the city.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('mission-hotEdge')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();

  await page.keyboard.press('Enter');
  await page.getByTestId('mission-hotEdge').click();
  await page.getByTestId('choice-confirm').click();
  await readToTheEnd(page);
  await expect(page.locator('app-mission-goal')).toContainText('The hot edge');
});

test('a double press on "Start mission" leaves the question open (AC-APP-003.7)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Only on a phone does the answer come where the button was');
  await page.setViewportSize(PHONE);
  await openHub(page, { ...AFTER_MISSION_2, briefingsSeen: ['foundation'] });
  const inside = async (id: string, x: number, y: number) => {
    const box = await page.getByTestId(id).boundingBox();
    if (!box) throw new Error(`no ${id}`);
    return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;
  };
  const start = await page.getByTestId('hub-start').boundingBox();
  if (!start) throw new Error('no hub-start');
  const x = start.x + start.width * 0.75;
  const y = start.y + start.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  // The second press has landed on the button that starts.
  expect(await inside('choice-confirm', x, y)).toBe(true);
  await expect(page.getByRole('dialog')).toContainText("You haven't chosen research");
});

test('the keyboard is enough to research and to start without it (AC-HUB-005.3, 005.5)', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones have no keyboard');
  await openHub(page, { ...AFTER_MISSION_2, briefingsSeen: ['foundation'] });
  const start = page.getByTestId('hub-start');
  await start.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText("You haven't chosen research");
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();

  const research = page.getByTestId('visit-research');
  await research.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const confirm = page.getByTestId('choice-confirm');
  await expect(confirm).toBeEnabled();
  // Past the other card and Cancel.
  for (let press = 0; press < 3; press++) await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(research).toContainText('Flare protection');
  await expect(research).toBeFocused();

  await start.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('goal-start')).toBeVisible();
});
