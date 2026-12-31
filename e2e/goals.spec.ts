import { expect, type Page, test } from '@playwright/test';
import { MARK } from '../src/game/scenarios/goals';
import {
  boxOf,
  PHONE_SIZES,
  postNotices,
  press,
  screenPlaces,
  setSafeAreaInsets,
  slidIn,
  startMission,
  viewportOf,
} from './helpers';

const MAP = { width: 18, height: 32 };
/** The middle of the start, on which the first squad and the camp centre stand. */
const START = { x: 9.5, y: 8.5 };

const goals = (page: Page) => page.getByTestId('goal');

/**
 * Every goal is on the screen, below the bar, with nothing over it and none of its text cut off
 * or on that of another.
 */
async function expectReadable(page: Page, count = 3) {
  // In this order, because the goals come after the first frame and only then slide in.
  await expect(goals(page)).toHaveCount(count);
  await slidIn(page);
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const bar = document.querySelector('app-resource-bar')?.getBoundingClientRect().bottom ?? 0;
    let above = bar;
    for (const goal of document.querySelectorAll<HTMLElement>('[data-testid="goal"]')) {
      const name = goal.textContent.trim();
      const box = goal.getBoundingClientRect();
      if (box.height < 32) found.push(`${name}: only ${box.height} high`);
      if (box.top < above) found.push(`${name}: over what is above it`);
      above = box.bottom;
      if (box.left < 0 || box.right > innerWidth) found.push(`${name}: beyond the screen`);
      for (const part of goal.querySelectorAll<HTMLElement>('.text, .amount')) {
        const text = document.createRange();
        text.selectNodeContents(part);
        for (const line of text.getClientRects()) {
          const inside =
            line.left >= box.left - 0.5 &&
            line.right <= box.right + 0.5 &&
            line.top >= box.top - 2 &&
            line.bottom <= box.bottom + 2;
          if (!inside) found.push(`${name}: cut off`);
        }
      }
      for (const x of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        for (const y of [0.1, 0.5, 0.9]) {
          const top = document.elementFromPoint(box.left + x * box.width, box.top + y * box.height);
          if (!goal.contains(top)) found.push(`${name}: under ${top?.outerHTML.slice(0, 80)}`);
        }
      }
    }
    return found;
  });
  expect(problems).toEqual([]);
}

/** The bottom of the last goal, and whether the goals are rows under the bar. */
async function lastGoal(page: Page) {
  const { y, height } = await boxOf(goals(page).last());
  const size = viewportOf(page);
  return { bottom: y + height, rows: size.width < size.height && size.width <= 640 };
}

async function openMenu(page: Page, isMobile: boolean) {
  await page.getByTestId('action-home').click();
  const at = await screenPlaces(page, MAP, START);
  await press(page, isMobile, at(START.x, START.y));
  await expect(page.locator('app-construction-menu section')).toBeVisible();
}

for (const { width, height } of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`nothing covers the goals at ${width} × ${height} (AC-STO-003.1, AC-STO-003.7)`, async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width, height });
    await startMission(page, 'long-goals');
    await expectReadable(page);

    await postNotices(page, {
      urgency: 'alert',
      text: 'Substrate refinery under attack',
      place: { x: 5, y: 5 },
    });
    await expectReadable(page);
    const { bottom, rows } = await lastGoal(page);
    if (rows) {
      expect((await boxOf(page.getByTestId('notifications'))).y).toBeGreaterThanOrEqual(bottom);
    }

    await openMenu(page, isMobile);
    await expectReadable(page);
    const menu = await boxOf(page.locator('app-construction-menu section'));
    if (rows) expect(menu.y).toBeGreaterThanOrEqual(bottom);
    else expect((await boxOf(goals(page).first())).x).toBeGreaterThanOrEqual(menu.x + menu.width);
  });

  test(`past messages scroll inside the dialog at ${width} × ${height} (AC-STO-002.6)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await startMission(page, 'arrival-fee');
    // Paused first, or the mission would go on to send its own.
    await page.getByTestId('pause-toggle').click();
    await page.evaluate(() => {
      const { ng } = window as unknown as {
        ng: { getComponent(el: Element | null): { sent: { set(all: object[]): void } } };
      };
      const screen = ng.getComponent(document.querySelector('app-mission-screen'));
      screen.sent.set(
        Array.from({ length: 30 }, (_, i) => ({
          who: i % 2 ? 'mandato' : 'dietz',
          // Long enough to take more than one line on a phone.
          key: 'arrivalFee.radio.teamFound.1',
          tick: i * 100,
        })),
      );
    });
    await expect(page.getByTestId('pause-messages')).toContainText('30');
    await postNotices(page, { urgency: 'info', who: 'dietz', title: 'Anselm Dietz', text: 'Hold' });
    await expect(page.getByTestId('notifications')).toBeVisible();
    await page.getByTestId('pause-messages').click();
    const dialog = page.locator('app-pause-menu .panel');
    const list = page.locator('app-message-history ul');
    await expect(list.locator('li')).toHaveCount(30);
    const back = page.getByTestId('messages-back');
    const check = async () => {
      const panel = await boxOf(dialog);
      const toggle = await boxOf(page.getByTestId('pause-toggle'));
      const button = await boxOf(back);
      expect(panel.y).toBeGreaterThanOrEqual(0);
      expect(panel.y + panel.height).toBeLessThanOrEqual(toggle.y);
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.y).toBeGreaterThanOrEqual(panel.y);
      expect(button.y + button.height).toBeLessThanOrEqual(panel.y + panel.height);
    };
    await check();
    await expect(page.getByTestId('notifications')).toBeHidden();
    // Scrolled to the newest, and the list is what scrolls.
    const scroll = () =>
      list.evaluate((el) => ({
        scrolls: el.scrollHeight > el.clientHeight,
        atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
        atStart: el.scrollTop === 0,
      }));
    expect(await scroll()).toMatchObject({ scrolls: true, atEnd: true });
    await list.evaluate((el) => (el.scrollTop = 0));
    expect(await scroll()).toMatchObject({ atStart: true });
    await check();
    // It keeps clear of a menu on the left, or makes way for it. Mission 1 has no menu to open.
    const setBeside = (beside: boolean) =>
      page
        .locator('app-pause-menu')
        .evaluate((el, on) => el.classList.toggle('beside-panel', on), beside);
    await setBeside(true);
    if (width <= 640) await expect(dialog).toBeHidden();
    else {
      const beside = await boxOf(dialog);
      expect(beside.x).toBeGreaterThanOrEqual(18 * 16);
      expect(beside.x + beside.width).toBeLessThanOrEqual(width);
    }
    await setBeside(false);
    // Back is visible, and returns with the mission still paused.
    await back.click();
    await expect(page.getByTestId('pause-messages')).toBeFocused();
    await expect(page.getByTestId('pause-toggle')).toHaveText('Continue');
    // The answers stay at the bottom, so Cancel comes where Continue was (D-57.2).
    const resume = await boxOf(page.getByTestId('pause-continue'));
    await page.getByTestId('pause-restart').click();
    const cancel = await boxOf(page.getByTestId('pause-cancel'));
    expect(Math.abs(cancel.y - resume.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(cancel.x - resume.x)).toBeLessThanOrEqual(1);
  });

  test(`a paused game lists the goals at ${width} × ${height} (AC-STO-003.5)`, async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width, height });
    await startMission(page, 'long-goals');
    await expectReadable(page);
    const { bottom, rows } = await lastGoal(page);
    await page.getByTestId('pause-toggle').click();
    const dialog = page.locator('app-pause-menu .panel');
    await expect(dialog.locator('li')).toHaveCount(3);
    const panel = await boxOf(dialog);
    const toggle = await boxOf(page.getByTestId('pause-toggle'));
    expect(panel.y).toBeGreaterThanOrEqual(rows ? bottom : 44);
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(toggle.y);
    // All of its buttons are in it, and every goal can be scrolled to.
    for (const name of ['continue', 'restart', 'leave']) {
      const button = await boxOf(page.getByTestId(`pause-${name}`));
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.y + button.height).toBeLessThanOrEqual(panel.y + panel.height);
    }
    const last = dialog.locator('li').last();
    await last.scrollIntoViewIfNeeded();
    const item = await boxOf(last);
    expect(item.y + item.height).toBeLessThanOrEqual(panel.y + panel.height);
    const beside = (await boxOf(page.getByTestId('pause-continue'))).x > item.x + item.width;
    expect(beside).toBe(height <= 480);
    // The dialog has them, so the list is hidden, unless it is a part of the bar.
    if (rows) await expectReadable(page);
    else await expect(goals(page).first()).toBeHidden();
    await page.getByTestId('pause-toggle').click();
    await expect(dialog).toHaveCount(0);
    await expectReadable(page);

    // The dialog makes way for a menu on a narrow screen, and then the list is back.
    await openMenu(page, isMobile);
    await page.getByTestId('pause-toggle').click();
    if (width <= 640) {
      await expect(dialog).toBeHidden();
      await expectReadable(page);
    } else {
      const [besides, menu] = [
        await boxOf(dialog),
        await boxOf(page.locator('app-construction-menu section')),
      ];
      expect(besides.x).toBeGreaterThanOrEqual(menu.x + menu.width);
      expect(besides.x + besides.width).toBeLessThanOrEqual(width);
      await expect(goals(page).first()).toBeHidden();
    }
  });
}

test('the paused game has the messages that were sent (AC-STO-002.6)', async ({ page }) => {
  await startMission(page, 'arrival-fee');
  const message = page.locator('app-notification-area li', { has: page.locator('app-portrait') });
  await expect(message).toHaveCount(1);
  const name = await message.locator('strong').innerText();
  await page.getByTestId('pause-toggle').click();
  await expect(page.getByTestId('pause-messages')).toHaveText(/Messages \([1-9]\d*\)/);
  await page.getByTestId('pause-messages').click();
  await expect(page.locator('app-message-history li').last()).toContainText(name);
});

test('the practice battle has no past messages (AC-STO-002.6)', async ({ page }) => {
  await startMission(page);
  await page.getByTestId('pause-toggle').click();
  await expect(page.getByTestId('pause-continue')).toBeVisible();
  await expect(page.getByTestId('pause-messages')).toHaveCount(0);
});

test('a radio message has a portrait of 44 pixels, with the name above the text (D-35.10)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await startMission(page, 'long-goals');
  await postNotices(page, { urgency: 'info', who: 'dietz', title: 'Anselm Dietz', text: 'Hold' });
  const portrait = await boxOf(page.locator('app-notification-area app-portrait'));
  const name = await boxOf(page.locator('app-notification-area strong'));
  const textTop = await page.locator('app-notification-area .words').evaluate((words) => {
    const range = document.createRange();
    range.selectNodeContents(words);
    range.setStartAfter(words.querySelector('strong') as Element);
    return range.getBoundingClientRect().top;
  });
  expect(textTop).toBeGreaterThanOrEqual(name.y + name.height - 1);
  expect(portrait.width).toBe(44);
  expect(name.x).toBeGreaterThanOrEqual(portrait.x + portrait.width);
});

test('the goals keep clear of the notch (AC-APP-003.4)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Needs CDP to set the insets');
  await setSafeAreaInsets(page, { top: 50, right: 30, bottom: 20, left: 40 });
  for (const size of [
    { width: 412, height: 915 },
    { width: 915, height: 412 },
  ]) {
    await page.setViewportSize(size);
    await startMission(page, 'long-goals');
    await expectReadable(page);
    for (const goal of await goals(page).all()) {
      const box = await boxOf(goal);
      expect(box.x).toBeGreaterThanOrEqual(40);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width - 30);
    }
  }
});

test('the map beside a goal stays usable (AC-STO-003.7)', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await startMission(page, 'long-goals');
  await expectReadable(page);
  const box = await boxOf(goals(page).first());
  const isMap = await page
    .locator('canvas')
    .evaluate(
      (el, [x = 0, y = 0]) => document.elementFromPoint(x, y) === el,
      [box.x + box.width + 4, box.y + box.height / 2],
    );
  expect(isMap).toBe(true);
});

test('a goal is done, goes, and the next one comes (AC-STO-003.3, AC-STO-003.4)', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.addInitScript(() => {
    const slid: string[] = [];
    Object.assign(window, { slid });
    document.addEventListener('animationstart', ({ target }) => {
      if (target instanceof HTMLLIElement && target.closest('app-goal-list')) {
        slid.push(target.textContent.trim());
      }
    });
  });
  /** The goals that slid in so far, in order. */
  const slidGoals = () => page.evaluate(() => (window as unknown as { slid: string[] }).slid);
  await startMission(page, 'goals');
  const mark = page.getByRole('button', { name: 'Take a squad to the mark' });
  await expect(mark).toBeVisible();
  await expect(goals(page)).toHaveCount(1);
  await slidIn(page);
  await expect.poll(slidGoals).toEqual(['Take a squad to the mark']);

  // Choosing it moves the camera to its place.
  await press(page, isMobile, await middleOf(page));
  const at = await screenPlaces(page, MAP, MARK);
  await press(page, isMobile, at(START.x, START.y));
  await expect(page.getByTestId('action-stop')).toBeVisible();
  const { x, y } = at(MARK.x, MARK.y);
  // Not so soon that it makes a double tap.
  await page.waitForTimeout(400);
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y, { button: 'right' });

  const done = page.getByRole('button', { name: 'Done: Take a squad to the mark' });
  await expect(done).toBeVisible({ timeout: 15_000 });
  await expect(goals(page).last()).toContainText(/Wait for the signal\s*0:0\d/);
  // The browser says so in a frame of its own.
  await expect
    .poll(slidGoals)
    .toEqual(['Take a squad to the mark', expect.stringContaining('Wait for the signal')]);
  await expect(done).toHaveCount(0, { timeout: 8000 });
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page).last()).toContainText(/meeting point\s*0\/2/, { timeout: 15_000 });
});

// The mission is only played to its end in the game tests (D-11.5).
test('The hot edge opens with its first goal (AC-ENC-002.1)', async ({ page }) => {
  await startMission(page, 'hotEdge');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the mobile camp');
});

test('The dark edge opens with its first goal (AC-ENC-003.1)', async ({ page }) => {
  await startMission(page, 'darkEdge');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the mobile camp near the ice');
});

test('Collateral opens with its first goal (AC-ENC-004.1)', async ({ page }) => {
  await startMission(page, 'collateral');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the camp, and spare the tower');
});

test('Hostile takeover opens with its first goal (AC-WAR-002.1)', async ({ page }) => {
  await startMission(page, 'hostileTakeover');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the mobile camp');
});

test('the harder Hostile takeover opens with the same goal (REQ-WAR-009)', async ({ page }) => {
  await startMission(page, 'hostileTakeoverHarder');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the mobile camp');
});

test('the harder Run on the bank gives less time, and counts six waves (AC-WAR-010.1)', async ({
  page,
}) => {
  await startMission(page, 'runOnTheBankHarder');
  await expect(goals(page)).toContainText(/Prepare the city for the attack\s*[23]:\d\d/);
  await page.getByRole('button', { name: 'Start now' }).click();
  await expect(goals(page).last()).toContainText(/Hold the city\s*0\/6/);
});

for (const [name, criterion] of [
  ['assetRecovery', 'AC-WAR-006.1'],
  ['assetRecoveryHarder', 'AC-WAR-006.1'],
  ['shortSupply', 'AC-WAR-008.1'],
  ['shockTreatment', 'AC-WAR-012.1'],
  ['throughTheGardens', 'AC-WAR-013.1'],
] as const) {
  test(`${name} opens with its first goal (${criterion})`, async ({ page }) => {
    await startMission(page, name);
    await expect(goals(page)).toHaveCount(1);
    await expect(goals(page)).toContainText('Deploy the mobile camp');
  });
}

test('The big strike opens with its first goal (AC-WAR-007.1)', async ({ page }) => {
  await startMission(page, 'bigStrike');
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page)).toContainText('Deploy the mobile camp');
});

for (const size of [...PHONE_SIZES, { width: 1280, height: 720 }]) {
  test(`Run on the bank opens with a countdown that a key ends at ${size.width} × ${size.height} (AC-WAR-003.2)`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await startMission(page, 'runOnTheBank');
    await expectReadable(page, 1);
    await expect(goals(page)).toContainText(/Prepare the city for the attack\s*[34]:\d\d/);
    const button = page.getByRole('button', { name: 'Start now' });
    const box = await boxOf(button);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    await button.press('Enter');
    await expect(goals(page).last()).toContainText(/Hold the city\s*0\/5/);
    await expect(button).toHaveCount(0);
  });
}

/** The middle of the first goal on the screen. */
async function middleOf(page: Page) {
  const box = await boxOf(goals(page).first());
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
