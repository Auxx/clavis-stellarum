import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import {
  claimPlan,
  INDEX,
  parseIndex,
  planOfBranch,
  planStates,
  readPlans,
  readyPlans,
  releasePlan,
} from './plans.mjs';

const index = (...rows) =>
  [
    '# Plans',
    '',
    '| ID | Plan | Step | Depends on | Implementer | Status |',
    '| -- | ---- | ---- | ---------- | ----------- | ------ |',
    ...rows.map(
      ([id, depends, status]) =>
        `| #${id} | [P${id}](${id}.md) | 1 | ${depends} | Main | ${status} |`,
    ),
    '',
    'After the table.',
  ].join('\n');

// #2 unblocks #4 and #5, #3 unblocks nothing.
const PLANS = index(
  [1, '-', 'Done'],
  [2, '#1', '-'],
  [3, '#1', '-'],
  [4, '#2', '-'],
  [5, '#4', '-'],
);
const branch = (name) => ({ name, sha: '', author: 'A', date: '', subject: '' });

describe('parseIndex', () => {
  it('reads plans, notes after the link and Windows line breaks', () => {
    const text = index([1, '-', 'Done'], [2, '#1', 'Skipped'], [3, '#1 #2', '-']);
    const noted = text.replace('(3.md)', '(3.md) (only if needed)').replaceAll('\n', '\r\n');
    expect(parseIndex(noted)).toEqual([
      {
        id: 1,
        title: 'P1',
        file: 'docs/plans/1.md',
        dependsOn: [],
        implementer: 'Main',
        finished: 'Done',
      },
      {
        id: 2,
        title: 'P2',
        file: 'docs/plans/2.md',
        dependsOn: [1],
        implementer: 'Main',
        finished: 'Skipped',
      },
      {
        id: 3,
        title: 'P3 (only if needed)',
        file: 'docs/plans/3.md',
        dependsOn: [1, 2],
        implementer: 'Main',
        finished: null,
      },
    ]);
  });

  it.each([
    ['an unknown status', index([1, '-', 'In progress']), /status "In progress"/],
    ['unreadable dependencies', index([1, 'none', '-']), /dependencies "none"/],
    ['an unknown dependency', index([1, '#9', '-']), /#1 depends on #9/],
    ['a repeated number', index([1, '-', '-'], [1, '-', '-']), /used twice/],
    ['a missing table', '# Plans', /no table/],
    ['a row that is not a plan', index(['x', '-', '-']), /not a plan row/],
  ])('refuses %s', (_, text, message) => {
    expect(() => parseIndex(text)).toThrow(message);
  });

  it("reads this repository's index", () => {
    const root = resolve(import.meta.dirname, '../../../..');
    expect(parseIndex(readFileSync(join(root, INDEX), 'utf8')).length).toBeGreaterThanOrEqual(40);
  });
});

describe('planStates', () => {
  it('tells which plan a branch claims', () => {
    expect(
      ['plan-26', 'plan-08-camera', 'plan-index', 'plan-2x', 'my-plan-2'].map(planOfBranch),
    ).toEqual([26, 8, null, null, null]);
  });

  it('sorts ready plans by how much work they unblock', () => {
    const states = planStates(parseIndex(PLANS), []);
    expect(readyPlans(states).map((p) => [p.id, p.unblocks])).toEqual([
      [2, 2],
      [3, 0],
    ]);
    expect(states.map((p) => p.state)).toEqual(['done', 'ready', 'ready', 'waiting', 'waiting']);
  });

  it('leaves out claimed plans, and keeps a finished plan finished when its branch is left', () => {
    const states = planStates(parseIndex(PLANS), [branch('plan-2-old-name'), branch('plan-1')]);
    expect(states[0].state).toBe('done');
    expect(states[1].state).toBe('in progress');
    expect(readyPlans(states).map((p) => p.id)).toEqual([3]);
  });

  it('counts a skipped dependency as finished', () => {
    const states = planStates(parseIndex(index([1, '-', 'Skipped'], [2, '#1', '-'])), []);
    expect(states[1].state).toBe('ready');
  });
});

describe('claims', () => {
  let folder;
  let first;
  let second;

  const clone = (name) => {
    const path = join(folder, name);
    git(folder, 'clone', '--quiet', 'origin.git', name);
    git(path, 'config', 'user.name', 'Claude');
    git(path, 'config', 'user.email', 'claude@example.com');
    git(path, 'config', 'commit.gpgsign', 'false');
    return path;
  };
  const claimed = (cwd) =>
    readPlans(cwd)
      .plans.filter((p) => p.state === 'in progress')
      .map((p) => p.id);
  const commit = (cwd, file) => {
    writeFileSync(join(cwd, file), file);
    git(cwd, 'add', '.');
    git(cwd, 'commit', '--quiet', '-m', `Add ${file}`);
  };
  /** Runs `action` in the moment between a claim's fetch and its push. */
  const beforePush = (cwd, action) => {
    const hook = join(cwd, '.git/hooks/pre-push');
    mkdirSync(join(cwd, '.git/hooks'), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\n${action}\n`, { mode: 0o755 });
  };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'ai-tools-plans-'));
    git(folder, 'init', '--quiet', '--bare', '-b', 'master', 'origin.git');
    first = clone('first');
    git(first, 'switch', '--quiet', '-C', 'master');
    mkdirSync(join(first, 'docs/plans'), { recursive: true });
    writeFileSync(join(first, INDEX), PLANS);
    git(first, 'add', '.');
    git(first, 'commit', '--quiet', '-m', 'Add the plans');
    git(first, 'push', '--quiet', 'origin', 'master');
    second = clone('second');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  });

  it('claims the best plan, and the next agent gets another one', () => {
    expect(claimPlan(first).branch).toBe('plan-2');
    expect(git(first, 'branch', '--show-current')).toBe('plan-2');
    expect(claimPlan(second).branch).toBe('plan-3');
    expect(claimed(first)).toEqual([2, 3]);
    expect(() => claimPlan(second)).toThrow('No plan is ready');
  });

  it('pushes later work to the claimed branch', () => {
    claimPlan(first, 3);
    commit(first, 'work.txt');
    git(first, 'push', '--quiet', 'origin', 'plan-3');
    expect(readPlans(second).plans[2].claims[0].subject).toBe('Add work.txt');
  });

  it('refuses plans that are taken, waiting, done or unknown', () => {
    claimPlan(first, 2);
    expect(() => claimPlan(second, 2)).toThrow(/already claimed by plan-2 \(Claude/);
    expect(() => claimPlan(second, 5)).toThrow('waiting for #4');
    expect(() => claimPlan(second, 1)).toThrow('is done');
    expect(() => claimPlan(second, 9)).toThrow('no plan #9');
  });

  it('refuses to start with uncommitted changes, and claims nothing', () => {
    writeFileSync(join(first, INDEX), 'changed');
    expect(() => claimPlan(first)).toThrow('uncommitted');
    expect(claimed(second)).toEqual([]);
  });

  it('loses a race for a given plan, and moves on when any plan will do', () => {
    const other = git(first, 'rev-parse', 'origin/master');
    const race = `git --git-dir="${join(folder, 'origin.git').replaceAll('\\', '/')}" update-ref refs/heads/plan-2 ${other}`;
    beforePush(first, race);
    expect(() => claimPlan(first, 2)).toThrow('just claimed');
    expect(git(first, 'branch', '--show-current')).toBe('master');

    git(first, 'push', '--quiet', '--no-verify', 'origin', ':plan-2');
    expect(claimPlan(first).branch).toBe('plan-3');
  });

  it('reports a failed push as an error, not as a lost race', () => {
    beforePush(first, 'exit 1');
    expect(() => claimPlan(first)).toThrow('git push failed');
  });

  it('releases a claim so that it can be claimed again', () => {
    claimPlan(first, 2);
    expect(releasePlan(second, 2).name).toBe('plan-2');
    expect(claimPlan(second, 2).branch).toBe('plan-2');
    expect(() => releasePlan(second, 3)).toThrow("isn't claimed");
  });

  it('releases a branch with unmerged work only when forced', () => {
    claimPlan(first, 2);
    commit(first, 'work.txt');
    git(first, 'push', '--quiet', 'origin', 'plan-2');
    expect(() => releasePlan(second, 2)).toThrow(/Add work\.txt/);
    expect(claimed(second)).toEqual([2]);
    releasePlan(second, 2, { force: true });
    expect(claimed(second)).toEqual([]);
  });

  it('reports branches of plans that are not in the index', () => {
    git(first, 'push', '--quiet', 'origin', 'master:refs/heads/plan-99');
    expect(readPlans(second).unknown.map(({ name }) => name)).toEqual(['plan-99']);
  });
});
