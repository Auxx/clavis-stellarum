import { execFileSync, spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

/** The screens that are pictured. The phone is the size of a common one, with touch. */
export const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  landscape: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 720 } },
};

/** A GIF shows this many pictures a second, which is what a GIF can time exactly. */
const FRAME_RATE = 12.5;

/** How long the development server may take to start. */
const START_MS = 120_000;

/**
 * Reads a step: `click:<test ID>`, `key:<key>`, `at:<x>,<y>`, `wait:<ms>` or `skip:<ms>`. The place of `at` is a
 * part of the width and the height, so that one step fits every size. Throws on anything else.
 */
export function parseStep(text) {
  const [, kind, value] = /^(\w+):(.+)$/.exec(text) ?? [];
  if (kind === 'click' || kind === 'key') return { kind, value };
  if ((kind === 'wait' || kind === 'skip') && /^\d+$/.test(value))
    return { kind, value: Number(value) };
  if (kind === 'at') {
    const place = value.split(',').map(Number);
    if (place.length === 2 && place.every((part) => part >= 0 && part <= 1)) {
      return { kind, value: place };
    }
  }
  throw new Error(`Can't read the step "${text}". See --help`);
}

/**
 * The folder `path` for the pictures, from the root of the repository. Throws if it is outside, also
 * through a symbolic link, or not in `tmp/`, which git ignores.
 */
export function outputFolder(root, path) {
  const folder = resolve(root, path);
  const inside = relative(join(root, 'tmp'), folder);
  if (inside.startsWith('..') || isAbsolute(inside)) {
    throw new Error(`${path} is not in tmp/`);
  }
  for (let part = folder; part !== resolve(root); part = dirname(part)) {
    if (existsSync(part) && lstatSync(part).isSymbolicLink()) {
      throw new Error(`${relative(root, part)} is a symbolic link`);
    }
  }
  return folder;
}

const answers = (url) =>
  fetch(url).then(
    () => true,
    () => false,
  );

/**
 * Makes sure the game is served at `url`, and returns what stops the server again. A server that is
 * already there is used and left alone.
 */
async function serve(root, url) {
  if (await answers(url)) return () => undefined;
  const { hostname, port } = new URL(url);
  if (hostname !== 'localhost') throw new Error(`Nothing answers at ${url}`);
  const server = spawn(
    process.execPath,
    [join(root, 'node_modules/@angular/cli/bin/ng.js'), 'serve', '--port', port || '80'],
    { cwd: root, stdio: 'ignore' },
  );
  const stop = () => server.kill();
  const end = Date.now() + START_MS;
  while (!(await answers(url))) {
    if (server.exitCode !== null || Date.now() > end) {
      stop();
      throw new Error('The development server did not start. Run npm start to see why');
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  return stop;
}

/**
 * Opens `target`: a path, such as `/`, or a mission or play test by its name, with the cards of
 * `choose` pressed in the dialog before it.
 */
async function open(page, url, target, { debug, choose = [] }) {
  if (target.startsWith('/')) {
    await page.goto(new URL(target, url).href);
    return;
  }
  await page.goto(new URL(debug ? '/?test&debug' : '/?test', url).href);
  await page.getByTestId('practice-battle').click();
  const button = page.getByTestId(`play-${target}`);
  await button
    .first()
    .waitFor({ timeout: 5000 })
    .catch(async () => {
      const all = await page
        .locator('[data-testid^="play-"]')
        .evaluateAll((found) => found.map((el) => el.getAttribute('data-testid').slice(5)));
      throw new Error(
        `There is no play test ${target}. There are: ${all.filter((name) => name !== 'back').join(', ')}`,
      );
    });
  await button.click();
  // From mission 3 on, a dialog asks what the player has in the mission (REQ-APP-010).
  const confirm = page.getByTestId('choice-confirm');
  await page.locator('app-mission-screen').or(confirm).first().waitFor();
  if (await confirm.isVisible()) {
    for (const card of choose) await page.getByTestId(`play-test-${card}`).click({ timeout: 5000 });
    await confirm.click();
  } else if (choose.length > 0) throw new Error(`There is nothing to choose for ${target}`);
  await page.locator('app-mission-screen > canvas').first().waitFor();
}

/** How far `skip` moves the clock at a time: what the game makes up for in one frame (A-1.10). */
const SKIP_MS = 250;

async function take(page, { kind, value }) {
  if (kind === 'click') await page.getByTestId(value).click();
  if (kind === 'key') await page.keyboard.press(value);
  if (kind === 'wait') await page.waitForTimeout(value);
  if (kind === 'skip') {
    for (let left = value; left > 0; left -= SKIP_MS) {
      await page.clock.fastForward(Math.min(left, SKIP_MS));
    }
  }
  if (kind === 'at') {
    const { width, height } = page.viewportSize();
    await page.mouse.click(value[0] * width, value[1] * height);
  }
}

/** Films `seconds` of the page as a GIF, on a clock that it moves itself, so that it runs evenly. */
async function film(page, seconds, file) {
  const frames = mkdtempSync(join(tmpdir(), 'shots-'));
  try {
    const count = Math.max(1, Math.round(seconds * FRAME_RATE));
    for (let i = 0; i < count; i++) {
      await page.clock.runFor(1000 / FRAME_RATE);
      await page.screenshot({
        path: join(frames, `${String(i).padStart(4, '0')}.jpg`),
        type: 'jpeg',
        quality: 90,
      });
    }
    execFileSync(
      'ffmpeg',
      [
        ...['-v', 'error', '-y', '-framerate', String(FRAME_RATE)],
        ...['-i', join(frames, '%04d.jpg'), '-filter_complex'],
        // 256 colours, because fewer show as noise on the ground.
        "[0]scale='min(780,iw)':-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=none",
        file,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('A GIF needs ffmpeg', { cause: error });
    throw error;
  } finally {
    rmSync(frames, { recursive: true, force: true });
  }
}

/** Puts pictures side by side, at one height, in `file`. */
async function sheet(browser, pictures, file) {
  const page = await browser.newPage({ viewport: { width: 100, height: 100 } });
  const images = pictures.map(
    (picture) => `<img src="data:image/png;base64,${picture.toString('base64')}">`,
  );
  await page.setContent(
    `<style>body{margin:0}div{display:inline-flex;gap:12px;background:#777}img{height:900px}</style><div>${images.join('')}</div>`,
  );
  await page.locator('img').last().waitFor();
  // Runs in the page.
  /* global document */
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  await page.locator('div').screenshot({ path: file });
  await page.close();
}

/**
 * Pictures `target` at each of `sizes` after `steps`, and returns `{ files, errors }`: the files from
 * the root of the repository, and what went wrong in the page. With `gif`, that many seconds are filmed
 * instead. With several sizes, there is also a picture with all of them side by side.
 */
export async function takeShots(root, options) {
  const { target, sizes, steps, url, out, debug, choose, gif } = options;
  const folder = outputFolder(root, out);
  let chromium, otherChromium;
  try {
    ({ chromium } = await import('@playwright/test'));
    ({ otherChromium } = await import('./chromium.mjs'));
  } catch (error) {
    throw new Error(`Run npm ci first, with the Node in .nvmrc: ${error.message}`, {
      cause: error,
    });
  }
  mkdirSync(folder, { recursive: true });
  const stop = await serve(root, url);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: otherChromium() });
    const name = target.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'start';
    const errors = [];
    const shots = await Promise.all(
      sizes.map(async (size) => {
        const context = await browser.newContext({ ...SIZES[size], deviceScaleFactor: 2 });
        const page = await context.newPage();
        page.on('pageerror', ({ message }) => errors.push(`${size}: ${message}`));
        if (gif || steps.some(({ kind }) => kind === 'skip')) await page.clock.install();
        await open(page, url, target, { debug, choose });
        for (const step of steps) await take(page, step);
        const file = join(folder, `${name}-${size}.${gif ? 'gif' : 'png'}`);
        if (gif) {
          await film(page, gif, file);
          return { file };
        }
        const picture = await page.screenshot();
        writeFileSync(file, picture);
        return { file, picture };
      }),
    );
    const files = shots.map(({ file }) => file);
    if (!gif && shots.length > 1) {
      files.push(join(folder, `${name}-all.png`));
      await sheet(
        browser,
        shots.map(({ picture }) => picture),
        files.at(-1),
      );
    }
    return { files: files.map((file) => relative(root, file).replaceAll('\\', '/')), errors };
  } finally {
    await browser?.close();
    stop();
  }
}
