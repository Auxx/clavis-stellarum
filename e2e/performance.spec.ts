import { expect, test, type Page } from '@playwright/test';
import { startMission, viewportOf } from './helpers';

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

/** Notes how long each frame takes from now on, and returns what gives the longest so far. */
async function watchFrames(page: Page) {
  const frames = await page.evaluateHandle(() => {
    const seen = { longest: 0 };
    let last = performance.now();
    const next = (now: number) => {
      seen.longest = Math.max(seen.longest, now - last);
      last = now;
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
    return seen;
  });
  return () => frames.evaluate(({ longest }) => longest);
}

test.describe('a jungle', { tag: '@perf' }, () => {
  // The stress scenario has no thicket and a still camera, so it misses what new terrain costs.
  test('has no long frames while the camera zooms and moves (NF-4.4)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'It needs a mouse');
    await startMission(page, 'shortSupply', { debug: true });
    await page.waitForTimeout(3000);
    const { width, height } = viewportOf(page);
    const longestFrame = await watchFrames(page);

    await page.mouse.move(width / 2, height / 2);
    for (const deltaY of [100, -100, 100, -100]) {
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, deltaY);
        await page.waitForTimeout(30);
      }
      // Lets the terrain be drawn again at the new zoom.
      await page.waitForTimeout(400);
    }
    const zooming = await longestFrame();

    for (const [x, y] of [
      [-1, 0],
      [-1, 0],
      [-1, 0],
      [0, 1],
      [0, 1],
      [1, 0],
      [1, 0],
      [0, -1],
      [-1, -1],
    ] as const) {
      const dx = x * width * 0.4;
      const dy = y * height * 0.35;
      await page.mouse.move(width / 2 - dx, height / 2 - dy);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(width / 2 + dx, height / 2 + dy, { steps: 12 });
      await page.mouse.up({ button: 'middle' });
    }
    const longest = await longestFrame();
    console.log(
      `Jungle: longest frame ${zooming.toFixed(1)} ms zooming, ${longest.toFixed(1)} ms in all`,
    );
    expect(longest).toBeLessThanOrEqual(LONGEST_FRAME_MS);
  });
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
