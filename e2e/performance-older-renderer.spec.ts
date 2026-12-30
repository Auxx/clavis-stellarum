import { expect, test } from '@playwright/test';
import { JUNGLES, longestJungleFrame } from './jungle-frames';

/** More than with the newer renderer, because this one is slower at drawing terrain. */
const LONGEST_FRAME_MS = 100;

// Chromium has two renderers. Chrome draws with the newer one, Graphite, on many computers, and
// browsers such as Vivaldi with the older one, which is much slower with long paths (NF-4.1).
// A file of its own, because the browser has to start with another option.
test.use({
  launchOptions: async ({ launchOptions }, use) => {
    await use({
      ...launchOptions,
      args: [...(launchOptions.args ?? []), '--disable-features=SkiaGraphite'],
    });
  },
});

test.describe('a jungle, with the older renderer', { tag: '@perf' }, () => {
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
