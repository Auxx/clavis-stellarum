import { expect, test, type Page } from '@playwright/test';
import { startMission, viewportOf } from './helpers';
import { JUNGLES, longestJungleFrame } from './jungle-frames';

/** What `docs/requirements/app.md` asks for with 80 units (AC-APP-004.1). */
const LEAST_FPS = { phone: 30, desktop: 60 };
/** A 60 Hz screen measures a little under 60 when nothing is wrong. */
const FPS_TOLERANCE = 1;
/**
 * Less than the second in AC-APP-004.2, because the overlay is only updated and read a
 * few times a second, and so can miss the end of a spell.
 */
const MOST_BEHIND_MS = 500;
const MEASURE_MS = 20_000;
const READ_EVERY_MS = 250;
/** The longest a frame may take while the camera moves over a jungle, where most is drawn anew. */
const LONGEST_FRAME_MS = 50;

const NAMES = ['fps', 'tick-average', 'tick-worst', 'behind', 'dropped', 'units', 'start'] as const;
type Reading = Record<(typeof NAMES)[number], number>;

/** Reads the whole debug overlay at one moment. */
function read(page: Page): Promise<Reading> {
  return page.evaluate(
    (names) =>
      Object.fromEntries(
        names.map((name) => [
          name,
          Number(document.querySelector(`[data-testid="debug-${name}"]`)?.textContent),
        ]),
      ) as Reading,
    NAMES,
  );
}

/** Few units drawn large, or all of them drawn small. Either can be the slower one. */
const VIEWS = ['starting view', 'whole map'] as const;
type View = (typeof VIEWS)[number];

/** Runs the stress scenario with the CPU slowed down, and returns what the overlay showed. */
async function measure(page: Page, view: View, slowdown: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  await startMission(page, 'stress', { debug: true });
  await expect(page.getByTestId('debug-units')).toHaveText('80');
  if (view === 'whole map') {
    const { width, height } = viewportOf(page);
    await page.mouse.move(width / 2, height / 2);
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 100);
  }
  // The first seconds draw every sprite for the first time.
  await page.waitForTimeout(3000);

  const before = await read(page);
  const readings: Reading[] = [];
  for (let ms = 0; ms < MEASURE_MS; ms += READ_EVERY_MS) {
    await page.waitForTimeout(READ_EVERY_MS);
    readings.push(await read(page));
  }
  const average = (name: keyof Reading) =>
    readings.reduce((sum, reading) => sum + reading[name], 0) / readings.length;
  const most = (name: keyof Reading) => Math.max(...readings.map((reading) => reading[name]));
  const result = {
    fps: average('fps'),
    leastFps: Math.min(...readings.map(({ fps }) => fps)),
    tickAverageMs: average('tick-average'),
    tickWorstMs: most('tick-worst'),
    behindMs: most('behind'),
    droppedMs: most('dropped') - before.dropped,
    startMs: before.start,
  };
  console.log(
    `${test.info().project.name}, ${view}, CPU ${slowdown}x slower: ` +
      Object.entries(result)
        .map(([name, value]) => `${name} ${value.toFixed(1)}`)
        .join(', '),
  );
  return result;
}

test.describe('a jungle', { tag: '@perf' }, () => {
  // The stress scenario has no thicket and a still camera, so it misses what new terrain costs.
  for (const jungle of JUNGLES) {
    test(`has no long frames while the camera zooms and moves over ${jungle} (NF-4.4)`, async ({
      page,
      isMobile,
    }) => {
      test.skip(isMobile, 'It needs a mouse');
      expect(await longestJungleFrame(page, jungle)).toBeLessThanOrEqual(LONGEST_FRAME_MS);
    });
  }
});

test.describe('the stress scenario', { tag: '@perf' }, () => {
  test.setTimeout(90_000);

  for (const view of VIEWS) {
    test(`keeps up, ${view} (AC-APP-004.1, AC-APP-004.2, AC-APP-002.2)`, async ({
      page,
      isMobile,
    }) => {
      const { fps, behindMs, startMs } = await measure(page, view, 1);
      const least = isMobile ? LEAST_FPS.phone : LEAST_FPS.desktop;
      expect.soft(fps).toBeGreaterThanOrEqual(least - FPS_TOLERANCE);
      expect.soft(behindMs).toBeLessThanOrEqual(MOST_BEHIND_MS);
      expect.soft(startMs).toBeLessThan(5000);
    });

    // Only a rough guide to cheaper phones, so nothing is expected of it.
    test(`is measured with a CPU 4 times slower, ${view}`, async ({ page }) => {
      await measure(page, view, 4);
    });
  }
});
