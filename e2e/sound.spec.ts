import { expect, type Page, test } from '@playwright/test';

/** How many files `src/sounds/` has. */
const SOUND_FILES = 28;

/** Counts the files that the browser could decode, and watches the context that plays them. */
async function watchAudio(page: Page) {
  await page.addInitScript(() => {
    const seen = { decoded: 0, contexts: [] as AudioContext[] };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (data: ArrayBuffer) {
      const buffer = await decode.call(this, data);
      seen.decoded++;
      return buffer;
    };
    const Context = window.AudioContext;
    window.AudioContext = class extends Context {
      constructor() {
        super();
        seen.contexts.push(this);
      }
    };
    Object.assign(window, { seenAudio: seen });
  });
  return () =>
    page.evaluate(() => {
      const { seenAudio } = window as unknown as {
        seenAudio: { decoded: number; contexts: AudioContext[] };
      };
      return {
        decoded: seenAudio.decoded,
        states: seenAudio.contexts.map(({ state }) => state),
      };
    });
}

test('sounds load with the page, and begin with the first press (AC-SND-004.1, 004.2)', async ({
  page,
}) => {
  const audio = await watchAudio(page);
  await page.goto('/');
  await expect.poll(audio).toEqual({ decoded: SOUND_FILES, states: [] });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByRole('heading').first().click();
  await expect.poll(audio).toEqual({ decoded: SOUND_FILES, states: ['running'] });
  expect(requests).toEqual([]);
});
