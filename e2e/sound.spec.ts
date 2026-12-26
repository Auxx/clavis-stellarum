import { readdirSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const SOUND_FILES = readdirSync('src/sounds').filter((name) => name.endsWith('.mp3')).length;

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
  browserName,
}) => {
  const audio = await watchAudio(page);
  await page.goto('/');
  await expect.poll(audio).toEqual({ decoded: SOUND_FILES, states: [] });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.getByRole('heading').first().click();
  // Without a sound card, as in CI, Firefox never says that a context runs.
  const state = browserName === 'firefox' ? expect.any(String) : 'running';
  await expect.poll(audio).toEqual({ decoded: SOUND_FILES, states: [state] });
  expect(requests).toEqual([]);
});

test('sounds load only once the first screen shows', async ({ page }) => {
  // On a slow connection, they would hold up the text that the screen waits for.
  await page.route('**/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.addInitScript(() => {
    const shown: boolean[] = [];
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (String(input).includes('.mp3')) shown.push(document.querySelector('h1') !== null);
      return original(input, init);
    };
    Object.assign(window, { shownAtFetch: shown });
  });
  const shown = () =>
    page.evaluate(() => (window as unknown as { shownAtFetch: boolean[] }).shownAtFetch);
  await page.goto('/');
  await expect.poll(async () => (await shown()).length).toBe(SOUND_FILES);
  expect(await shown()).not.toContain(false);
});

test('a button is heard, pressed by the mouse or by Enter (AC-SND-001.4)', async ({
  page,
  browserName,
}) => {
  // Without a sound card, as in CI, Firefox never says that a context runs, so nothing plays.
  test.skip(browserName === 'firefox', 'No running audio context without a sound card');
  await page.addInitScript(() => {
    const seen = { started: 0 };
    const create = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      seen.started++;
      return create.call(this);
    };
    Object.assign(window, { seenSounds: seen });
  });
  const audio = await watchAudio(page);
  const started = () =>
    page.evaluate(
      () => (window as unknown as { seenSounds: { started: number } }).seenSounds.started,
    );
  await page.goto('/');
  // A press that is no button, so that sound runs before one is pressed.
  await page.getByRole('heading').first().click();
  await expect.poll(audio).toEqual({ decoded: SOUND_FILES, states: ['running'] });
  expect(await started()).toBe(0);
  const settings = page.getByTestId('settings');
  await settings.click();
  await expect.poll(started).toBe(1);
  // The dialog is a part of its own that may still load, and Escape closes only what is there.
  await expect(page.getByTestId('mute-all')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('mute-all')).toBeHidden();
  // The same sound doesn't start again within 60 ms (AC-SND-003.4), and the test can be faster.
  await page.waitForTimeout(100);
  await settings.press('Enter');
  await expect.poll(started).toBe(2);
});
