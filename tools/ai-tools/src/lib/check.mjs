import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

/** Where the full output of every check goes, from the root of the repository. */
export const LOG_FOLDER = 'tmp/check';

/** The most lines of a failed check that are shown. The rest is in its log. */
const EXCERPT_LINES = 60;

/**
 * Every check: the script in package.json, what to add to it, and whether it runs by itself.
 * Two slow game tests run out of time when other checks take the processor.
 */
export const CHECKS = {
  lint: { script: 'lint', args: [] },
  format: { script: 'format:check', args: [] },
  ui: { script: 'test:ui', args: ['--watch=false'] },
  build: { script: 'test:build', args: [] },
  tools: { script: 'test:tools', args: [] },
  game: { script: 'test:game', args: ['--run'], alone: true },
};

/**
 * What to run for the spec files or folders `paths`: `[{ name, script, args }]`, the tests of the
 * game and those of the app apart, because they have their own runners.
 */
export function testsFor(root, paths) {
  const groups = { ui: [], game: [], build: [], tools: [] };
  for (const path of paths) {
    const full = resolve(root, path);
    const file = relative(root, full).replaceAll('\\', '/');
    if (!existsSync(full)) throw new Error(`There is no ${path}`);
    const folder = statSync(full).isDirectory();
    if (!folder && !/\.spec\.m?ts$|\.spec\.mjs$/.test(file)) {
      throw new Error(`${path} is not a spec or a folder`);
    }
    const [name] =
      Object.entries({
        game: ['src/game'],
        ui: ['src/app'],
        build: ['src/service-worker', 'tools/build'],
        tools: ['tools/ai-tools'],
      }).find(([, starts]) =>
        starts.some((start) => file === start || file.startsWith(`${start}/`)),
      ) ?? [];
    if (!name) throw new Error(`${path} has no unit tests. End-to-end tests run with npm run e2e`);
    groups[name].push(name === 'ui' && folder ? `${file}/**/*.spec.ts` : file);
  }
  return Object.entries(groups)
    .filter(([, files]) => files.length)
    .map(([name, files]) => ({
      name,
      ...CHECKS[name],
      args: [
        ...CHECKS[name].args,
        ...(name === 'ui' ? files.map((file) => `--include=${file}`) : files),
      ],
    }));
}

/** The lines of a failed check that say what is wrong, at most `limit`. */
export function excerpt(output, limit = EXCERPT_LINES) {
  const lines = stripVTControlCharacters(output)
    .replaceAll('\r\n', '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    // The passed files of Vitest and Angular.
    .filter((line) => line && !/^\s*✓/.test(line));
  // Vitest first lists the files, then explains the failures. ESLint, TypeScript and Prettier
  // write little but the failures, and at the end how many there are.
  const start = lines.findIndex((line) => /⎯ Failed (Tests|Suites) |^\s*FAIL\s/.test(line));
  const failures = start < 0 ? lines : lines.slice(start);
  if (failures.length <= limit) return failures;
  const left = `… ${failures.length - limit} more lines`;
  return start < 0 ? [left, ...failures.slice(-limit)] : [...failures.slice(0, limit), left];
}

/** What Vitest says about the number of tests, such as `2011 passed (2011)`, or ''. */
export function testCount(output) {
  return /^\s*Tests\s+(.+)$/m.exec(stripVTControlCharacters(output))?.[1].trim() ?? '';
}

/** Runs a script of package.json and resolves with `{ code, output }`. */
function runScript(root, { script, args }) {
  return new Promise((done, fail) => {
    // `node --run` needs no npm, which Windows can't start without a shell.
    const child = spawn(process.execPath, ['--run', script, '--', ...args], {
      cwd: root,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: undefined },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const parts = [];
    child.stdout.on('data', (data) => parts.push(data));
    child.stderr.on('data', (data) => parts.push(data));
    child.on('error', fail);
    child.on('close', (code) => {
      done({ code: code ?? 1, output: Buffer.concat(parts).toString('utf8') });
    });
  });
}

/**
 * Runs `checks` (`[{ name, script, args, alone }]`), at the same time where they allow it, and
 * calls `report` with each result as it comes: `{ name, passed, seconds, tests, log, excerpt }`.
 * Returns the results in the order of `checks`.
 */
export async function runChecks(root, checks, report = () => {}, run = runScript) {
  if (!existsSync(join(root, 'node_modules'))) {
    throw new Error('The dependencies are missing. Run npm ci first');
  }
  mkdirSync(join(root, LOG_FOLDER), { recursive: true });
  const one = async (check) => {
    const start = performance.now();
    const { code, output } = await run(root, check);
    const log = `${LOG_FOLDER}/${check.name}.log`;
    writeFileSync(join(root, log), stripVTControlCharacters(output));
    const result = {
      name: check.name,
      passed: code === 0,
      seconds: Math.round((performance.now() - start) / 1000),
      tests: testCount(output),
      log,
      excerpt: code === 0 ? [] : excerpt(output),
    };
    report(result);
    return result;
  };
  const results = await Promise.all(checks.filter(({ alone }) => !alone).map(one));
  for (const check of checks.filter(({ alone }) => alone)) results.push(await one(check));
  const order = checks.map(({ name }) => name);
  return results.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
}
