import { expect, type Locator, type Page, test } from '@playwright/test';
import { TICK_RATE } from '../src/game/clock';
import type { MissionResult } from '../src/game/mission-result';
import { DIALOGUE, type Line } from '../src/game/story/dialogue';
import { type Statement, statementOf } from '../src/game/story/statement';
import { textsByKey } from '../src/game/testing/dialogue-document';
import { VALUES } from '../src/game/values';
import story from '../src/i18n/en/story.json';
import { boxOf, drag, PHONE_SIZES, startMission, viewportOf } from './helpers';

/** The mission screen, through Angular's tools for debugging, which only a development build has. */
interface Screen {
  result: { set(result: MissionResult): void };
  statement: { set(statement: Statement): void };
  lossMessage: { set(message: object): void };
}

/**
 * The longest bill there is: mission 1, which has the most charges, after a long mission with
 * flares and losses, from a balance that needs rounding.
 */
const LONGEST = statementOf('arrivalFee', VALUES.statements.openingBalance + 1, {
  outcome: 'won',
  ticks: 100 * 60 * TICK_RATE,
  flares: 25,
  unitsLost: 120,
  enemiesDestroyed: 300,
});

const LOST: MissionResult = {
  outcome: 'lost',
  ticks: 100 * 60 * TICK_RATE,
  flares: 2,
  unitsLost: 120,
  enemiesDestroyed: 300,
};

const TEXTS = textsByKey(story);
const textOf = ({ key }: Line) => TEXTS.get(key) ?? '';
/** The longest of what is said about losing any mission. */
const MESSAGE = Object.values(DIALOGUE)
  .flatMap(({ radio }) => radio.filter(({ onLoss }) => onLoss).flatMap(({ lines }) => lines))
  .reduce((longest, line) => (textOf(line).length > textOf(longest).length ? line : longest));

/** Puts an end on the screen of mission 1, which takes too long to play to it. */
async function end(page: Page, ending: { statement: Statement } | { message: object }) {
  await startMission(page, '/?scenario=arrival-fee');
  await page.evaluate(
    ({ ending, result }) => {
      const { ng } = window as unknown as { ng: { getComponent(el: Element | null): Screen } };
      const screen = ng.getComponent(document.querySelector('app-mission-screen'));
      if ('statement' in ending) screen.statement.set(ending.statement);
      else screen.lossMessage.set(ending.message);
      screen.result.set(result);
    },
    { ending, result: LOST },
  );
}

/** Inside the screen, so that all of it can be seen. */
async function expectInside(page: Page, locator: Locator) {
  const { width, height } = viewportOf(page);
  const box = await boxOf(locator);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
}

async function expectButton(page: Page, testId: string) {
  const button = page.getByTestId(testId);
  await expectInside(page, button);
  const box = await boxOf(button);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

for (const { width, height } of PHONE_SIZES) {
  test.describe(`on a screen of ${width} × ${height}`, () => {
    test.beforeEach(async ({ page, isMobile }) => {
      test.skip(!isMobile, 'The narrow and low screens are phones');
      await page.setViewportSize({ width, height });
    });

    test('the longest statement can be read to its end and left (REQ-STO-004)', async ({
      page,
    }) => {
      await end(page, { statement: LONGEST });
      await expect(page.getByTestId('statement-line')).toHaveCount(LONGEST.lines.length);
      await expectInside(page, page.getByRole('dialog'));
      await expectButton(page, 'statement-done');

      // The last row of the paper comes into view, above the button.
      const last = page.getByText('Thank you for choosing Hartmann-Valois.');
      await last.scrollIntoViewIfNeeded();
      await expectInside(page, last);
      const row = await boxOf(last);
      const button = await boxOf(page.getByTestId('statement-done'));
      expect(row.y + row.height).toBeLessThanOrEqual(button.y);
      await expectButton(page, 'statement-done');

      await page.getByTestId('statement-done').click();
      await expect(page.locator('canvas')).toHaveCount(0);
    });

    test('a lost story mission shows what was said, with its choices (AC-STO-004.6)', async ({
      page,
    }) => {
      await end(page, { message: MESSAGE });
      await expect(page.getByTestId('result-message')).toHaveText(textOf(MESSAGE));
      await expectInside(page, page.getByRole('dialog'));
      // The last row of the counts, which comes just before the buttons.
      const last = page.getByTestId('result-destroyed');
      await last.scrollIntoViewIfNeeded();
      await expectInside(page, last);
      await expect(page.getByTestId('result-leave')).toHaveText('Back to the briefing');
      for (const testId of ['result-again', 'result-leave']) {
        await page.getByTestId(testId).scrollIntoViewIfNeeded();
        await expectButton(page, testId);
      }
    });
  });
}

test('a finger can scroll a statement that is higher than the screen', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phones are scrolled with a finger');
  await page.setViewportSize({ width: 640, height: 360 });
  await end(page, { statement: LONGEST });
  const paper = page.getByRole('group', { name: 'Statement of account' });
  const box = await boxOf(paper);
  const from = { x: box.x + box.width / 2, y: box.y + box.height - 20 };
  await drag(page, from, { x: from.x, y: box.y + 20 }, 0, 100);
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
});
