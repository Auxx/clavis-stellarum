import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Aux's theme for Tiks (D-52.6). */
export const THEME = {
  name: 'custom',
  baseFreq: 350,
  noiseColor: 'white',
  oscType: 'sine',
  filterFreq: 6000,
  filterQ: 1.5,
  attack: 0.002,
  decay: 1,
  brightness: 4000,
};

/**
 * What Tiks plays for each file in `src/sounds/`, and how loud the file is. The loudness is that of the
 * recording it replaced, which was balanced against the other sounds.
 */
export const TIKS_SOUNDS = {
  button: { plays: 'click', loudness: 0.038 },
  alert: { plays: 'error', loudness: 0.12 },
  warning: { plays: 'warning', loudness: 0.095 },
  radio: { plays: 'notify', loudness: 0.076 },
};

const RATE = 44_100;
/** Longer than any sound of Tiks in its own themes. */
const SECONDS = 2;
/** Below this part of the loudest sample, the start and the end of a sound count as silence. */
const SILENCE = 0.001;
/** How far a saved file may be from its loudness, in decibels. */
const TOLERANCE_DB = 1;

/** The RMS of the loudest 50 ms, with silence around the sound. */
export function loudness(samples, rate) {
  const window = Math.round(rate * 0.05);
  let sum = 0;
  let most = 0;
  for (let at = 0; at < samples.length; at++) {
    sum += samples[at] ** 2;
    if (at >= window) sum -= samples[at - window] ** 2;
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / window);
}

const peak = (samples) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

/** The sound without the silence before and after it. */
export function trim(samples) {
  const limit = peak(samples) * SILENCE;
  const heard = (sample) => Math.abs(sample) > limit;
  const start = samples.findIndex(heard);
  if (start < 0) throw new Error('The sound is silent');
  const end = samples.findLastIndex(heard) + 1;
  return samples.slice(start, end);
}

/**
 * The recorded sound without silence around it, and as loud as `target`. Throws if it would distort, or
 * goes on until the recording ends.
 */
export function prepare(samples, rate, target) {
  if (Math.abs(samples.at(-1)) > peak(samples) * SILENCE) {
    throw new Error('The sound is longer than the recording');
  }
  const sound = trim(samples);
  const factor = target / loudness(sound, rate);
  if (peak(sound) * factor > 1)
    throw new Error(`The sound would distort at a loudness of ${target}`);
  return sound.map((sample) => sample * factor);
}

/** Throws if a file called `name` came out too far from the loudness it should have. */
export function checkLoudness(name, loud, target) {
  if (Math.abs(20 * Math.log10(loud / target)) > TOLERANCE_DB) {
    throw new Error(`${name} came out at a loudness of ${loud.toFixed(3)}, not ${target}`);
  }
}

/** Runs in the page: what Tiks plays, as samples. */
/* global window, document, Event, OfflineAudioContext */
async function record({ plays, theme, rate, seconds }) {
  // Tiks makes its own context, so it gets one that records.
  const context = new OfflineAudioContext(1, rate * seconds, rate);
  Object.defineProperty(context, 'state', { value: 'running' });
  window.AudioContext = function () {
    return context;
  };
  // The same noise each time, so that the files only change when a sound does.
  let seed = 1;
  Math.random = () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const { tiks, defineTheme } = await import('/index.js');
  tiks.init({ theme: defineTheme(theme), respectReducedMotion: false });
  // It makes the context at the first press.
  document.dispatchEvent(new Event('mousedown'));
  tiks[plays]();
  const buffer = await context.startRendering();
  return [...buffer.getChannelData(0)];
}

/** The samples of each sound of Tiks, by the name of its file. */
async function recordAll() {
  let chromium, otherChromium, folder;
  try {
    ({ chromium } = await import('@playwright/test'));
    ({ otherChromium } = await import('./chromium.mjs'));
    folder = dirname(fileURLToPath(import.meta.resolve('@rexa-developer/tiks')));
  } catch (error) {
    throw new Error(`Run npm ci first, with the Node in .nvmrc: ${error.message}`, {
      cause: error,
    });
  }
  const browser = await chromium.launch({ executablePath: otherChromium() });
  try {
    const recorded = {};
    for (const [name, { plays }] of Object.entries(TIKS_SOUNDS)) {
      // A page for each, because Tiks keeps its context.
      const page = await browser.newPage();
      // Nothing is fetched: the page is empty, and the library comes from node_modules.
      await page.route('**/*', (route) => {
        const file = basename(new URL(route.request().url()).pathname);
        return file.endsWith('.js')
          ? route.fulfill({
              contentType: 'text/javascript',
              body: readFileSync(join(folder, file), 'utf8'),
            })
          : route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      });
      await page.goto('http://localhost/');
      const samples = await page.evaluate(record, {
        plays,
        theme: THEME,
        rate: RATE,
        seconds: SECONDS,
      });
      recorded[name] = Float32Array.from(samples);
      await page.close();
    }
    return recorded;
  } finally {
    await browser.close();
  }
}

function ffmpeg(args, input) {
  try {
    return execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], {
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 2 ** 26,
    });
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Making sounds needs ffmpeg', { cause: error });
    throw error;
  }
}

const RAW = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1'];

function save(samples, file) {
  const raw = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  ffmpeg([...RAW, '-i', '-', '-b:a', '128k', '-map_metadata', '-1', file], raw);
}

function read(file) {
  const raw = ffmpeg(['-i', file, ...RAW, '-']);
  // A copy, because the samples have to start at a multiple of 4 bytes.
  return new Float32Array(new Uint8Array(raw).buffer);
}

/**
 * Makes the files of `TIKS_SOUNDS`, checks how loud they came out, and puts them into `src/sounds/`
 * with `write`. Returns the name, loudness, peak and milliseconds of each.
 */
export async function makeTiksSounds(root, write) {
  const recorded = await recordAll();
  const folder = mkdtempSync(join(tmpdir(), 'sounds-'));
  try {
    const made = Object.entries(TIKS_SOUNDS).map(([name, { plays, loudness: target }]) => {
      const file = join(folder, `${name}.mp3`);
      save(prepare(recorded[name], RATE, target), file);
      const saved = read(file);
      const loud = loudness(saved, RATE);
      checkLoudness(name, loud, target);
      return {
        file,
        name,
        plays,
        loudness: loud,
        peak: peak(saved),
        ms: (saved.length / RATE) * 1000,
      };
    });
    // Only once all of them are right.
    if (write) {
      for (const { file, name } of made)
        copyFileSync(file, join(root, 'src/sounds', `${name}.mp3`));
    }
    return made.map(({ name, plays, loudness, peak, ms }) => ({ name, plays, loudness, peak, ms }));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
