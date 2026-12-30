import { expect, type Page, test } from '@playwright/test';
import { earliestNumberOf } from '../src/game/campaign/missions';
import { briefingOf, DIALOGUE, type Line, type StoryMission } from '../src/game/story/dialogue';
import { textsByKey } from '../src/game/testing/dialogue-document';
import story from '../src/i18n/en/story.json';
import { boxOf, PHONE_SIZES, setSafeAreaInsets, viewportOf } from './helpers';

// The conversations are opened from the development page, as nothing in the app opens one yet.

interface Talk {
  mission: StoryMission;
  id: string;
  lines: readonly Line[];
  action: string;
}

/** Every conversation of the dialogue. */
const TALKS: Talk[] = (Object.keys(DIALOGUE) as StoryMission[]).flatMap((mission) => [
  {
    mission,
    id: 'briefing',
    lines: briefingOf(mission, false, earliestNumberOf(mission)),
    action: 'Start mission',
  },
  ...Object.entries(DIALOGUE[mission].hub).map(([id, lines]) => ({
    mission,
    id,
    lines,
    action: 'Done',
  })),
]);

const TEXTS = textsByKey(story);
const textOf = ({ key }: Line) => TEXTS.get(key) ?? '';
const longestOf = ({ lines }: Talk) => Math.max(...lines.map((line) => textOf(line).length));
/** The one with the longest line of all. */
const LONGEST = TALKS.reduce((best, talk) => (longestOf(talk) > longestOf(best) ? talk : best));
const BRIEFING = TALKS[0] as Talk;

const dialog = (page: Page) => page.getByRole('dialog');
const next = (page: Page) => page.getByTestId('conversation-next');
const leave = (page: Page) => page.getByTestId('conversation-leave');
const count = (page: Page) => page.getByTestId('conversation-count');
const opener = (page: Page, talk: Talk) => page.getByTestId(`open-${talk.id}`);

/** Whether all of the line, the speaker and the portrait can be seen without scrolling. */
const scrolls = (page: Page) =>
  page.locator('app-conversation .speech').evaluate((el) => el.scrollHeight - el.clientHeight);

async function open(page: Page, talk: Talk) {
  await page.goto(`/?conversation=${talk.mission}`);
  await opener(page, talk).click();
  await expect(next(page)).toBeFocused();
}

const SIZES = [...PHONE_SIZES, undefined];

for (const size of SIZES) {
  const where = size ? `at ${size.width} × ${size.height}` : 'at the default size';

  test(`every line fits and the button stays in its place ${where} (AC-APP-003.2, AC-APP-003.4)`, async ({
    page,
  }) => {
    if (size) await page.setViewportSize(size);
    // Every line takes its room from the start, so the first one shows whether all of them fit.
    // The page is loaded once for each mission, because loading takes most of the time.
    for (const mission of Object.keys(DIALOGUE)) {
      await page.goto(`/?conversation=${mission}`);
      for (const talk of TALKS.filter((other) => other.mission === mission)) {
        await opener(page, talk).click();
        await expect(next(page)).toBeFocused();
        await expect(page.locator('#conversation-text')).toHaveText(textOf(talk.lines[0] as Line));
        expect(await scrolls(page), `${talk.mission} ${talk.id}`).toBeLessThanOrEqual(0);
        await leave(page).click();
        await expect(dialog(page)).toHaveCount(0);
      }
    }
    for (const talk of [LONGEST, BRIEFING]) {
      await open(page, talk);
      const screen = viewportOf(page);
      const place = await boxOf(next(page));
      for (const [index, line] of talk.lines.entries()) {
        const at = `${talk.mission} ${talk.id}, line ${index + 1}`;
        await expect(count(page)).toHaveText(`${index + 1} of ${talk.lines.length}`);
        await expect(page.locator('#conversation-text')).toHaveText(textOf(line));
        expect(await scrolls(page), at).toBeLessThanOrEqual(0);
        expect(await boxOf(next(page)), at).toEqual(place);
        for (const part of [
          dialog(page),
          page.locator('app-conversation app-portrait'),
          page.locator('#conversation-speaker'),
          page.locator('#conversation-text'),
          count(page),
          leave(page),
          next(page),
        ]) {
          const box = await boxOf(part);
          expect(box.x, at).toBeGreaterThanOrEqual(0);
          expect(box.y, at).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, at).toBeLessThanOrEqual(screen.width);
          expect(box.y + box.height, at).toBeLessThanOrEqual(screen.height);
        }
        for (const button of [leave(page), next(page)]) {
          const box = await boxOf(button);
          expect(box.width, at).toBeGreaterThanOrEqual(44);
          expect(box.height, at).toBeGreaterThanOrEqual(44);
        }
        const last = index === talk.lines.length - 1;
        await expect(next(page)).toHaveAccessibleName(last ? talk.action : 'Next');
        await next(page).click();
      }
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.getByTestId('outcome')).toHaveText('finished');
    }
  });
}

test('a line too high for the screen scrolls above the buttons', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 200 });
  await open(page, LONGEST);
  expect(await scrolls(page)).toBeGreaterThan(0);
  const speech = await boxOf(page.locator('app-conversation .speech'));
  for (const button of [leave(page), next(page)]) {
    const box = await boxOf(button);
    expect(box.y).toBeGreaterThanOrEqual(speech.y + speech.height);
    expect(box.y + box.height).toBeLessThanOrEqual(200);
  }
});

test('the buttons stay clear of the notch and the system bars (AC-APP-003.4)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can pretend to have them');
  await page.setViewportSize({ width: 640, height: 360 });
  await setSafeAreaInsets(page, { top: 20, right: 40, bottom: 30, left: 40 });
  await open(page, LONGEST);
  const box = await boxOf(next(page));
  expect(box.x + box.width).toBeLessThanOrEqual(600);
  expect(box.y + box.height).toBeLessThanOrEqual(330);
  expect((await boxOf(page.locator('app-conversation app-portrait'))).x).toBeGreaterThanOrEqual(40);
  expect((await boxOf(dialog(page))).y).toBeGreaterThanOrEqual(20);
});

test('keeps the focus in the dialog, and gives it back when it closes', async ({ page }) => {
  await page.goto(`/?conversation=${BRIEFING.mission}`);
  const from = opener(page, BRIEFING);
  await from.focus();
  await page.keyboard.press('Enter');
  await expect(next(page)).toBeFocused();
  for (const key of ['Tab', 'Shift+Tab']) {
    for (const button of [leave, next, leave, next]) {
      await page.keyboard.press(key);
      await expect(button(page)).toBeFocused();
    }
  }
  // Beside the dialog, where the button that opened it is.
  const box = await boxOf(from);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(next(page)).toBeFocused();
  await expect(count(page)).toHaveText(`1 of ${BRIEFING.lines.length}`);

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveText('left');
  await expect(from).toBeFocused();

  // Read to the end with the keyboard, from the first line again.
  await page.keyboard.press('Enter');
  await expect(count(page)).toHaveText(`1 of ${BRIEFING.lines.length}`);
  for (let line = 1; line <= BRIEFING.lines.length; line++) await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveText('finished');
  await expect(from).toBeFocused();
});

test('a click on the button gives it the focus back from Leave, so that Enter goes on (AC-STO-005.1)', async ({
  page,
}) => {
  await open(page, BRIEFING);
  await page.keyboard.press('Tab');
  await expect(leave(page)).toBeFocused();
  await next(page).click();
  await expect(next(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(count(page)).toHaveText(`3 of ${BRIEFING.lines.length}`);
});

test('a held Enter goes on only once, when it opens and when it closes the dialog (AC-STO-005.1)', async ({
  page,
}) => {
  await page.goto(`/?conversation=${BRIEFING.mission}`);
  const from = opener(page, BRIEFING);
  const all = BRIEFING.lines.length;
  // Down again without going up is what a held key does.
  const holdOn = async () => {
    for (let repeat = 0; repeat < 3; repeat++) await page.keyboard.down('Enter');
  };
  await from.focus();
  await page.keyboard.down('Enter');
  await expect(next(page)).toBeFocused();
  await holdOn();
  await expect(count(page)).toHaveText(`1 of ${all}`);
  await page.keyboard.up('Enter');

  await page.keyboard.down('Enter');
  await holdOn();
  await expect(count(page)).toHaveText(`2 of ${all}`);
  await page.keyboard.up('Enter');

  for (let line = 3; line <= all; line++) await page.keyboard.press('Enter');
  await expect(count(page)).toHaveText(`${all} of ${all}`);
  await page.keyboard.down('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(from).toBeFocused();
  await holdOn();
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.up('Enter');

  // And a new press opens it again.
  await page.keyboard.press('Enter');
  await expect(count(page)).toHaveText(`1 of ${all}`);
});

test('the space bar goes on, once for each press (AC-STO-005.1)', async ({ page }) => {
  await page.goto(`/?conversation=${BRIEFING.mission}`);
  const from = opener(page, BRIEFING);
  const all = BRIEFING.lines.length;
  const hold = async () => {
    for (let repeat = 0; repeat < 3; repeat++) await page.keyboard.down('Space');
    await page.keyboard.up('Space');
  };
  await from.focus();
  await hold();
  await expect(count(page)).toHaveText(`1 of ${all}`);
  await hold();
  await expect(count(page)).toHaveText(`2 of ${all}`);
  for (let line = 3; line <= all; line++) await page.keyboard.press('Space');
  await expect(count(page)).toHaveText(`${all} of ${all}`);
  await hold();
  await expect(dialog(page)).toHaveCount(0);
  await expect(from).toBeFocused();
});

test('a tap or a click goes on, and it can be left at any line (AC-STO-005.1, AC-STO-005.2)', async ({
  page,
  hasTouch,
}) => {
  await open(page, BRIEFING);
  const all = BRIEFING.lines.length;
  const press = (button: ReturnType<typeof next>) => (hasTouch ? button.tap() : button.click());
  await press(next(page));
  await expect(count(page)).toHaveText(`2 of ${all}`);
  await press(leave(page));
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveText('left');
  await press(opener(page, BRIEFING));
  await expect(count(page)).toHaveText(`1 of ${all}`);
});
