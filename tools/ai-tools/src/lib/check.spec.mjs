import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHECKS, excerpt, runChecks, testCount, testsFor } from './check.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'check-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('CHECKS', () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

  it('names scripts that exist', () => {
    for (const { script } of Object.values(CHECKS)) expect(scripts).toHaveProperty([script]);
  });

  it('covers every part of npm test', () => {
    expect(scripts.test.split(' && ')).toEqual([
      `${scripts['test:ui']} --watch=false`,
      scripts['test:game'].replace('vitest', 'vitest run'),
      'npm run test:build',
      'npm run test:tools',
    ]);
  });
});

describe('testsFor', () => {
  beforeEach(() => {
    for (const folder of ['src/app/sound', 'src/game', 'tools/build', 'e2e']) {
      mkdirSync(join(root, folder), { recursive: true });
    }
    for (const file of ['src/game/clock.spec.ts', 'src/game/clock.ts', 'e2e/hub.spec.ts']) {
      writeFileSync(join(root, file), '');
    }
  });

  it('gives each path to its runner', () => {
    const tests = testsFor(root, ['src/app/sound/', 'src/game/clock.spec.ts', 'tools/build']);
    expect(tests.map(({ name, args }) => [name, args])).toEqual([
      ['ui', ['--watch=false', '--include=src/app/sound/**/*.spec.ts']],
      ['game', ['--run', 'src/game/clock.spec.ts']],
      ['build', ['tools/build']],
    ]);
  });

  it.each([
    ['src/game/none.spec.ts', 'There is no'],
    ['src/game/clock.ts', 'not a spec'],
    ['e2e/hub.spec.ts', 'npm run e2e'],
    ['src', 'has no unit tests'],
    ['..', 'has no unit tests'],
  ])('refuses %s', (path, message) => {
    expect(() => testsFor(root, [path])).toThrow(message);
  });
});

describe('excerpt', () => {
  it('starts at the first failure of Vitest, without colours and passed files', () => {
    const output =
      ' ✓ a.spec.ts\r\n\u001b[31m FAIL \u001b[39m b.spec.ts > adds\r\nAssertionError\r\n\r\n ✓ c.spec.ts\r\n Tests  1 failed';
    expect(excerpt(output)).toEqual([
      ' FAIL  b.spec.ts > adds',
      'AssertionError',
      ' Tests  1 failed',
    ]);
  });

  it('cuts failures at the end, and other output at the start', () => {
    expect(excerpt('FAIL a\n1\n2\n3', 2)).toEqual(['FAIL a', '1', '… 2 more lines']);
    expect(excerpt('0\n1\n2\n3', 2)).toEqual(['… 2 more lines', '2', '3']);
  });
});

it('reads the number of tests', () => {
  expect(testCount(' Test Files  2 passed (2)\n      Tests  28 passed (28)\n')).toBe(
    '28 passed (28)',
  );
  expect(testCount('All files pass linting.')).toBe('');
});

describe('runChecks', () => {
  const checks = [
    { name: 'game', script: 'g', args: [], alone: true },
    { name: 'lint', script: 'l', args: [] },
    { name: 'ui', script: 'u', args: [] },
  ];

  it('runs the lone ones last, reports each, and keeps the logs', async () => {
    mkdirSync(join(root, 'node_modules'));
    let running = 0;
    const seen = [];
    const run = async (_, { name }) => {
      running++;
      await new Promise((done) => setTimeout(done, 5));
      seen.push([name, running]);
      running--;
      return { code: name === 'lint' ? 1 : 0, output: `${name} says` };
    };
    const reported = [];
    const results = await runChecks(root, checks, ({ name }) => reported.push(name), run);
    expect(seen).toEqual([
      ['lint', 2],
      ['ui', 1],
      ['game', 1],
    ]);
    expect(reported).toEqual(['lint', 'ui', 'game']);
    expect(results.map(({ name, passed, excerpt: lines }) => [name, passed, lines])).toEqual([
      ['game', true, []],
      ['lint', false, ['lint says']],
      ['ui', true, []],
    ]);
    expect(readFileSync(join(root, 'tmp/check/lint.log'), 'utf8')).toBe('lint says');
  });

  it('says when the dependencies are missing', async () => {
    await expect(runChecks(root, checks)).rejects.toThrow('npm ci');
  });

  it('starts a script of package.json with its arguments', async () => {
    mkdirSync(join(root, 'node_modules'));
    writeFileSync(join(root, 'say.mjs'), 'console.log(process.argv[2]); process.exit(3);');
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { say: 'node say.mjs' } }));
    const [result] = await runChecks(root, [{ name: 'say', script: 'say', args: ['hello'] }]);
    expect(result).toMatchObject({ passed: false, excerpt: ['hello'] });
  });
});
