import type { Page } from '@playwright/test';
import { startMission, viewportOf } from './helpers';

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

/**
 * Zooms and pans fast over the jungle of Short supply, where most terrain is drawn anew, and returns
 * the longest frame in milliseconds. It needs a mouse.
 */
export async function longestJungleFrame(page: Page): Promise<number> {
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
  return longest;
}
