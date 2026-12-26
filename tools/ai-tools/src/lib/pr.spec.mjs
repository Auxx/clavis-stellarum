import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import { needsWork, readPullRequest, repositoryOf } from './pr.mjs';

const run = (name, status, conclusion, more) => ({
  name,
  status,
  conclusion,
  html_url: `https://x/${name}`,
  ...more,
});
const PULL = {
  number: 7,
  title: 'T',
  html_url: 'https://x/7',
  state: 'open',
  mergeable: true,
  head: { sha: 'abc', ref: 'plan-1' },
};

let cwd;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'pr-'));
  git(cwd, 'init', '--quiet', '-b', 'plan-1');
  git(cwd, 'remote', 'add', 'origin', 'https://github.com/o/r.git');
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

/** GitHub with these answers by path. Any other path fails the test. */
const github = (answers) => (path) => {
  if (!(path in answers)) throw new Error(`Unexpected ${path}`);
  return answers[path];
};
const answers = (pull, runs, statuses = []) => ({
  'repos/o/r/pulls/7': pull,
  'repos/o/r/commits/abc/check-runs?per_page=100&page=1': {
    total_count: runs.length,
    check_runs: runs,
  },
  'repos/o/r/commits/abc/status?per_page=100': { statuses },
});

it.each([
  'https://github.com/o/r',
  'https://github.com/o/r.git',
  'git@github.com:o/r.git',
  'http://proxy:80/git/o/r',
])('reads the repository from %s', (url) => {
  expect(repositoryOf(url)).toBe('o/r');
});

describe('readPullRequest', () => {
  it('sorts the checks, and gets what a failed one reported', () => {
    const runs = [
      run('a', 'completed', 'success'),
      run('b', 'completed', 'failure', { id: 5, output: { annotations_count: 1 } }),
      run('c', 'in_progress', null),
      run('d', 'completed', 'skipped'),
      run('e', 'completed', 'cancelled'),
    ];
    const statuses = [
      { context: 'netlify/x/deploy-preview', state: 'success', target_url: 'https://preview' },
    ];
    const pull = readPullRequest(
      cwd,
      7,
      github({
        ...answers(PULL, runs, statuses),
        'repos/o/r/check-runs/5/annotations?per_page=10': [
          { path: 'a.ts', start_line: 3, message: 'Wrong\n' },
        ],
      }),
    );
    expect(pull).toMatchObject({ state: 'open', conflicts: false, preview: 'https://preview' });
    expect(pull.checks.map(({ state }) => state)).toEqual([
      ...['passed', 'failed', 'running', 'skipped', 'failed', 'passed'],
    ]);
    expect(pull.checks[1].annotations).toEqual(['a.ts:3 Wrong']);
    expect(needsWork(pull)).toBe(true);
  });

  it('finds the open pull request of the branch', () => {
    const pull = readPullRequest(
      cwd,
      undefined,
      github({
        ...answers(PULL, []),
        'repos/o/r/pulls?head=o%3Aplan-1&state=all&per_page=100': [
          { number: 8, state: 'closed' },
          { number: 7, state: 'open' },
        ],
      }),
    );
    expect(pull.number).toBe(7);
  });

  it('says when the branch has none', () => {
    const api = github({ 'repos/o/r/pulls?head=o%3Aplan-1&state=all&per_page=100': [] });
    expect(() => readPullRequest(cwd, undefined, api)).toThrow('plan-1 has no pull request');
  });

  it('does not take an unknown answer about conflicts for a yes or a no', () => {
    const pull = readPullRequest(cwd, 7, github(answers({ ...PULL, mergeable: null }, [])));
    expect(pull.conflicts).toBeNull();
    expect(needsWork(pull)).toBe(false);
  });

  it('has no preview while Netlify builds it', () => {
    const statuses = [{ context: 'netlify/x/deploy-preview', state: 'pending', target_url: 'u' }];
    expect(readPullRequest(cwd, 7, github(answers(PULL, [], statuses))).preview).toBeNull();
  });
});

it('counts conflicts only until the merge', () => {
  expect(needsWork({ state: 'open', conflicts: true, checks: [] })).toBe(true);
  expect(needsWork({ state: 'merged', conflicts: true, checks: [] })).toBe(false);
});
