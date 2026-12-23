import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import {
  claimPlan,
  findPlan,
  milestoneOfIndex,
  parseIndex,
  PLANS_FOLDER,
  planStates,
  readPlans,
  readyPlans,
  releasePlan,
} from './plans.mjs';

const NAME = '2026-01-01-0.2.0-index.md';
const fileOf = (id) => `2026-01-02-0.2.0-${String(id).padStart(2, '0')}-p.md`;
const index = (...rows) =>
  [
    '# Plans',
    '',
    '| ID | Plan | Step | Depends on | Implementer | Status |',
    '| -- | ---- | ---- | ---------- | ----------- | ------ |',
    ...rows.map(
      ([id, depends, status]) =>
        `| #${id} | [P${id}](${fileOf(id)}) | 1 | ${depends} | Main | ${status} |`,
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
const parse = (text) => parseIndex(text, NAME);
const branch = (name) => ({ name, sha: '', author: 'A', date: '', subject: '' });

describe('parseIndex', () => {
  it('reads plans, notes after the link and Windows line breaks', () => {
    const text = index([1, '-', 'Done'], [2, '#1', 'Skipped'], [3, '#1 #2', '-']);
    const noted = text.replace('03-p.md)', '03-p.md) (only if needed)').replaceAll('\n', '\r\n');
    expect(parse(noted)).toEqual([
      {
        id: '0.2.0-01',
        milestone: '0.2.0',
        number: 1,
        title: 'P1',
        file: 'docs/plans/2026-01-02-0.2.0-01-p.md',
        dependsOn: [],
        implementer: 'Main',
        finished: 'Done',
      },
      {
        id: '0.2.0-02',
        milestone: '0.2.0',
        number: 2,
        title: 'P2',
        file: 'docs/plans/2026-01-02-0.2.0-02-p.md',
        dependsOn: ['0.2.0-01'],
        implementer: 'Main',
        finished: 'Skipped',
      },
      {
        id: '0.2.0-03',
        milestone: '0.2.0',
        number: 3,
        title: 'P3 (only if needed)',
        file: 'docs/plans/2026-01-02-0.2.0-03-p.md',
        dependsOn: ['0.2.0-01', '0.2.0-02'],
        implementer: 'Main',
        finished: null,
      },
    ]);
  });

  it.each([
    ['an unknown status', index([1, '-', 'In progress']), /status "In progress"/],
    ['unreadable dependencies', index([1, 'none', '-']), /dependencies "none"/],
    ['an unknown dependency', index([1, '#9', '-']), /0\.2\.0-01 depends on 0\.2\.0-09/],
    ['a repeated number', index([1, '-', '-'], [1, '-', '-']), /used twice/],
    ['a missing table', '# Plans', /no table/],
    [
      'a file of another milestone',
      index([1, '-', '-']).replace('0.2.0-01', '0.1.0-01'),
      /not named <date>-0\.2\.0-01/,
    ],
    ['a file of another plan', index([1, '-', '-']).replace('0.2.0-01', '0.2.0-02'), /not named/],
    ['a row that is not a plan', index(['x', '-', '-']), /not a plan row/],
  ])('refuses %s', (_, text, message) => {
    expect(() => parse(text)).toThrow(message);
  });

  it('takes the milestone from the name of the index', () => {
    expect(
      [NAME, '2026-01-01-first-try-index.md', 'README.md', 'index.md'].map(milestoneOfIndex),
    ).toEqual(['0.2.0', 'first-try', null, null]);
    expect(() => parseIndex(PLANS, 'README.md')).toThrow('not named');
  });

  it("reads this repository's indexes, which list every plan file", () => {
    const folder = resolve(import.meta.dirname, '../../../..', PLANS_FOLDER);
    const names = readdirSync(folder).filter((name) => name !== 'README.md');
    const indexes = names.filter(milestoneOfIndex);
    const plans = indexes.flatMap((name) =>
      parseIndex(readFileSync(join(folder, name), 'utf8'), name),
    );
    expect(plans.length).toBeGreaterThanOrEqual(40);
    expect(plans.map(({ file }) => file).sort()).toEqual(
      names
        .filter((name) => !indexes.includes(name))
        .map((name) => `${PLANS_FOLDER}/${name}`)
        .sort(),
    );
  });
});

describe('planStates', () => {
  it('tells which plan a branch claims', () => {
    const plans = parse(PLANS);
    const claimed = (name) =>
      planStates(plans, [branch(name)])
        .filter((plan) => plan.claims.length)
        .map((plan) => plan.number);
    expect(claimed('plan-0.2.0-02')).toEqual([2]);
    expect(claimed('plan-0.2.0-03-old-name')).toEqual([3]);
    // Another milestone, another number, and the names used before milestones had plans.
    for (const name of [
      'plan-0.1.0-02',
      'plan-0.2.0-020',
      'plan-2',
      'plan-02',
      'x-plan-0.2.0-02',
    ]) {
      expect(claimed(name)).toEqual([]);
    }
  });

  it('finds a plan by its id, or by its number when only one is open', () => {
    const old = parseIndex(
      index([1, '-', 'Done'], [2, '-', 'Done'], [3, '-', '-'], [9, '-', 'Done']).replaceAll(
        '0.2.0',
        '0.1.0',
      ),
      NAME.replace('0.2.0', '0.1.0'),
    );
    const plans = planStates([...old, ...parse(PLANS)], []);
    expect(findPlan(plans, '0.1.0-02').id).toBe('0.1.0-02');
    expect(['2', '02', '#2'].map((text) => findPlan(plans, text).id)).toEqual(
      Array(3).fill('0.2.0-02'),
    );
    expect(findPlan(plans, '9').id).toBe('0.1.0-09');
    expect(() => findPlan(plans, '3')).toThrow('0.1.0-03 or 0.2.0-03');
    expect(() => findPlan(plans, '1')).toThrow('0.1.0-01 or 0.2.0-01');
    expect(() => findPlan(plans, '7')).toThrow('no plan 7');
    expect(() => findPlan(plans, '0.3.0-01')).toThrow('no plan 0.3.0-01');
  });

  it('sorts ready plans by how much work they unblock', () => {
    const states = planStates(parse(PLANS), []);
    expect(readyPlans(states).map((p) => [p.number, p.unblocks])).toEqual([
      [2, 2],
      [3, 0],
    ]);
    expect(states.map((p) => p.state)).toEqual(['done', 'ready', 'ready', 'waiting', 'waiting']);
  });

  it('leaves out claimed plans, and keeps a finished plan finished when its branch is left', () => {
    const states = planStates(parse(PLANS), [
      branch('plan-0.2.0-02-old-name'),
      branch('plan-0.2.0-01'),
    ]);
    expect(states[0].state).toBe('done');
    expect(states[1].state).toBe('in progress');
    expect(readyPlans(states).map((p) => p.number)).toEqual([3]);
  });

  it('counts a skipped dependency as finished', () => {
    const states = planStates(parse(index([1, '-', 'Skipped'], [2, '#1', '-'])), []);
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
      .map((p) => p.number);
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
    mkdirSync(join(first, PLANS_FOLDER), { recursive: true });
    writeFileSync(join(first, PLANS_FOLDER, NAME), PLANS);
    git(first, 'add', '.');
    git(first, 'commit', '--quiet', '-m', 'Add the plans');
    git(first, 'push', '--quiet', 'origin', 'master');
    second = clone('second');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  });

  it('claims the best plan, and the next agent gets another one', () => {
    expect(claimPlan(first).branch).toBe('plan-0.2.0-02');
    expect(git(first, 'branch', '--show-current')).toBe('plan-0.2.0-02');
    expect(claimPlan(second).branch).toBe('plan-0.2.0-03');
    expect(claimed(first)).toEqual([2, 3]);
    expect(() => claimPlan(second)).toThrow('No plan is ready');
  });

  it('pushes later work to the claimed branch', () => {
    claimPlan(first, '3');
    commit(first, 'work.txt');
    git(first, 'push', '--quiet', 'origin', 'plan-0.2.0-03');
    expect(readPlans(second).plans[2].claims[0].subject).toBe('Add work.txt');
  });

  it('refuses plans that are taken, waiting, done or unknown', () => {
    claimPlan(first, '2');
    expect(() => claimPlan(second, '2')).toThrow(/already claimed by plan-0.2.0-02 \(Claude/);
    expect(() => claimPlan(second, '5')).toThrow('waiting for 0.2.0-04');
    expect(() => claimPlan(second, '1')).toThrow('is done');
    expect(() => claimPlan(second, '9')).toThrow('no plan 9');
  });

  it('refuses to start with uncommitted changes, and claims nothing', () => {
    writeFileSync(join(first, PLANS_FOLDER, NAME), 'changed');
    expect(() => claimPlan(first)).toThrow('uncommitted');
    expect(claimed(second)).toEqual([]);
  });

  it('loses a race for a given plan, and moves on when any plan will do', () => {
    const other = git(first, 'rev-parse', 'origin/master');
    const race = `git --git-dir="${join(folder, 'origin.git').replaceAll('\\', '/')}" update-ref refs/heads/plan-0.2.0-02 ${other}`;
    beforePush(first, race);
    expect(() => claimPlan(first, '2')).toThrow('just claimed');
    expect(git(first, 'branch', '--show-current')).toBe('master');

    git(first, 'push', '--quiet', '--no-verify', 'origin', ':plan-0.2.0-02');
    expect(claimPlan(first).branch).toBe('plan-0.2.0-03');
  });

  it('reports a failed push as an error, not as a lost race', () => {
    beforePush(first, 'exit 1');
    expect(() => claimPlan(first)).toThrow('git push failed');
  });

  it('releases a claim so that it can be claimed again', () => {
    claimPlan(first, '2');
    expect(releasePlan(second, '2').name).toBe('plan-0.2.0-02');
    expect(claimPlan(second, '2').branch).toBe('plan-0.2.0-02');
    expect(() => releasePlan(second, '3')).toThrow("isn't claimed");
  });

  it('releases a branch with unmerged work only when forced', () => {
    claimPlan(first, '2');
    commit(first, 'work.txt');
    git(first, 'push', '--quiet', 'origin', 'plan-0.2.0-02');
    expect(() => releasePlan(second, '2')).toThrow(/Add work\.txt/);
    expect(claimed(second)).toEqual([2]);
    releasePlan(second, '2', { force: true });
    expect(claimed(second)).toEqual([]);
  });

  it('reports branches of plans that are not in the index', () => {
    git(first, 'push', '--quiet', 'origin', 'master:refs/heads/plan-0.2.0-99');
    expect(readPlans(second).unknown.map(({ name }) => name)).toEqual(['plan-0.2.0-99']);
  });

  it('reads the indexes of all milestones, the oldest first', () => {
    const add = (name, text) => {
      writeFileSync(join(first, PLANS_FOLDER, name), text);
      git(first, 'add', '.');
      git(first, 'commit', '--quiet', '-m', `Add ${name}`);
      git(first, 'push', '--quiet', 'origin', 'master');
    };
    add('2025-01-01-0.1.0-index.md', index([1, '-', '-']).replaceAll('0.2.0', '0.1.0'));
    expect(readPlans(second).plans.map(({ id }) => id)).toEqual([
      '0.1.0-01',
      ...[1, 2, 3, 4, 5].map((n) => `0.2.0-0${n}`),
    ]);
    // 0.2.0-01 is done, so the number alone means the open one.
    expect(claimPlan(second, '1').branch).toBe('plan-0.1.0-01');

    add('2026-02-02-0.2.0-index.md', index([1, '-', '-']));
    expect(() => readPlans(second)).toThrow('0.2.0 has two indexes');
  });
});
