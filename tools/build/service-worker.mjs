/**
 * Finishes a build with its service worker (D-51.7). npm runs it after `npm run build`, as
 * `postbuild`. It lists every file of the output, and writes the list and a version, which changes
 * with any of them, into `service-worker.js`.
 *
 *   node tools/build/service-worker.mjs [folder]
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const SOURCE = fileURLToPath(
  new URL('../../src/service-worker/service-worker.ts', import.meta.url),
);
const OUTPUT = 'dist/clavis-stellarum/browser';
const WORKER = 'service-worker.js';
const PAGE = 'index.html';

/** Writes the worker into the folder of a build, and returns what it knows about the build. */
export async function writeServiceWorker(folder) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(join(folder, '/').length))
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path !== WORKER)
    .sort();
  if (!files.includes(PAGE)) throw new Error(`There is no ${PAGE} in ${folder}`);

  const page = readFileSync(join(folder, PAGE), 'utf8');
  const script = await bundle();
  // The script counts too, so that a worker never shares its store with a different one.
  const hash = createHash('sha256').update(script);
  for (const file of files) {
    const content = createHash('sha256').update(readFileSync(join(folder, file)));
    hash.update(`${file}\0${content.digest('hex')}\0`);
  }
  const about = {
    version: hash.digest('hex').slice(0, 16),
    files,
    page: files.filter((file) => file !== PAGE && page.includes(file)),
  };
  writeFileSync(join(folder, WORKER), `const BUILD = ${JSON.stringify(about)};\n${script}`);
  return about;
}

async function bundle() {
  const { outputFiles } = await build({
    entryPoints: [SOURCE],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2022',
    write: false,
  });
  return outputFiles[0].text;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { version, files } = await writeServiceWorker(resolve(process.argv[2] ?? OUTPUT));
  console.log(`Service worker of version ${version} with ${files.length} files`);
}
