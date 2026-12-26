import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeServiceWorker } from './service-worker.mjs';

const PAGE = '<link href="styles-AAAAAAAA.css"><script src="main-AAAAAAAA.js"></script>';

describe('the service worker of a build', () => {
  let folder;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'build-'));
    mkdirSync(join(folder, 'media'));
    put('index.html', PAGE);
    put('main-AAAAAAAA.js', 'main');
    put('chunk-AAAAAAAA.js', 'chunk');
    put('styles-AAAAAAAA.css', 'styles');
    put('media/hit-AAAAAAAA.mp3', 'hit');
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const put = (path, text) => writeFileSync(join(folder, path), text);

  it('lists every file but itself, also when it is built again', async () => {
    const first = await writeServiceWorker(folder);
    expect(first.files).toEqual([
      'chunk-AAAAAAAA.js',
      'index.html',
      'main-AAAAAAAA.js',
      'media/hit-AAAAAAAA.mp3',
      'styles-AAAAAAAA.css',
    ]);
    expect(await writeServiceWorker(folder)).toEqual(first);
  });

  it('names the files that the page asks for', async () => {
    expect((await writeServiceWorker(folder)).page).toEqual([
      'main-AAAAAAAA.js',
      'styles-AAAAAAAA.css',
    ]);
  });

  it('gets another version with any change, new file or new name', async () => {
    const versions = [(await writeServiceWorker(folder)).version];
    const changes = [
      () => put('media/hit-AAAAAAAA.mp3', 'louder'),
      () => put('index.html', `${PAGE} `),
      () => put('favicon.ico', 'icon'),
      () => {
        rmSync(join(folder, 'favicon.ico'));
        put('icon.ico', 'icon');
      },
    ];
    for (const change of changes) {
      change();
      versions.push((await writeServiceWorker(folder)).version);
    }
    expect(new Set(versions).size).toBe(changes.length + 1);
  });

  it('is a script that listens to what the browser tells it', async () => {
    await writeServiceWorker(folder);
    const heard = [];
    const self = { addEventListener: (name) => heard.push(name), registration: { scope: 'x' } };
    vm.runInNewContext(readFileSync(join(folder, 'service-worker.js'), 'utf8'), { self });
    expect(heard.sort()).toEqual(['fetch', 'install', 'message']);
  });

  it('fails without a build', async () => {
    rmSync(join(folder, 'index.html'));
    await expect(writeServiceWorker(folder)).rejects.toThrow('index.html');
  });
});
