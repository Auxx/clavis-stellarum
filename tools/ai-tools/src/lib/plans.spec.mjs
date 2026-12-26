import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { check, resolveConfig } from 'prettier';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.mjs';
import {
  claimPlan,
  findPlan,
  milestoneOfIndex,
  parsePlan,
  PLANS_FOLDER,
  planStates,
  readFolder,
  readPlans,
  readyPlans,
  releasePlan,
  renderIndex,
  updateIndexes,
} from './plans.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const NAME = '2026-01-01-0.2.0-index.md';
const fileOf = (id) => `2026-01-02-0.2.0-${String(id).padStart(2, '0')}-p.md`;
const plan = ([id, depends, status]) =>
  [
    `# Plan 0.2.0-${String(id).padStart(2, '0')}: P${id}`,
    '',
    '| Status | Step | Depends on | Implementer | Covers | Issue |',
    '| ------ | ---- | ---------- | ----------- | ------ | ----- |',
    `| ${status} | 1 | ${depends} | Main | - | - |`,
    '',
    'After the table.',
  ].join('\n');
const INDEX = [
  '# Plans',
  '',
  '<!-- plans:table -->',
  '<!-- /plans:table -->',
  '',
  'Written by hand.',
  '',
  '<!-- plans:graph -->',
  '<!-- /plans:graph -->',
  '',
].join('\n');
/** The files of a plans folder with one milestone, as `{ name: text }`. */
const folderOf = (...rows) => ({
  'README.md': '# Rules',
  [NAME]: INDEX,
  ...Object.fromEntries(rows.map((row) => [fileOf(row[0]), plan(row)])),
});
/** The same files, of milestone 0.1.0. */
const older = (files) =>
  Object.fromEntries(
    Object.entries(files).map(([name, text]) => [
      name.replace('0.2.0', '0.1.0').replace('2026', '2025'),
      text.replaceAll('0.2.0', '0.1.0'),
    ]),
  );
const read = (files) => readFolder(Object.keys(files), (name) => files[name]);

// #2 unblocks #4 and #5, #3 unblocks nothing.
const FILES = folderOf(
  [1, '-', 'Done'],
  [2, '#1', '-'],
  [3, '#1', '-'],
  [4, '#2', '-'],
  [5, '#4', '-'],
);
const PLANS = read(FILES).plans;
const branch = (name) => ({ name, sha: '', author: 'A', date: '', subject: '' });

describe('parsePlan', () => {
  it('reads the title and the table, with Windows line breaks too', () => {
    const text = plan([3, '#1 #2', 'Skipped']);
    const expected = {
      id: '0.2.0-03',
      milestone: '0.2.0',
      number: 3,
      title: 'P3',
      file: 'docs/plans/2026-01-02-0.2.0-03-p.md',
      step: 1,
      dependsOn: ['0.2.0-01', '0.2.0-02'],
      implementer: 'Main',
      finished: 'Skipped',
    };
    expect(parsePlan(text, fileOf(3))).toEqual(expected);
    expect(parsePlan(text.replaceAll('\n', '\r\n'), fileOf(3))).toEqual(expected);
    expect(parsePlan(plan([3, '-', '-']), fileOf(3))).toMatchObject({
      dependsOn: [],
      finished: null,
    });
  });

  const good = plan([1, '-', '-']);
  it.each([
    ['an unknown status', plan([1, '-', 'In progress']), /-01-p\.md:5: status "In progress"/],
    ['unreadable dependencies', plan([1, 'none', '-']), /dependencies "none"/],
    ['a step that is no number', good.replace('| 1 |', '| one |'), /step "one"/],
    ['the id of another plan', good.replace('0.2.0-01', '0.2.0-02'), /first line is not/],
    ['a missing title', good.replace('P1', ''), /first line is not/],
    ['a title that breaks the index', good.replace('P1', 'P [1]'), /title can't have/],
    ['a table without a status', good.replace('| Status ', ''), /no table/],
    ['a row with too few cells', good.replace(' - |\n\nA', '\n\nA'), /one row with 6 cells/],
    ['a second row', good.replace('\n\nA', '\n| - | 1 | - | Main | - | - |\n\nA'), /one row/],
    ['a file with only a title', '# Plan 0.2.0-01: P1', /no table/],
  ])('refuses %s', (_, text, message) => {
    expect(() => parsePlan(text, fileOf(1))).toThrow(message);
  });
});

describe('readFolder', () => {
  it('takes the milestone from the name of the index', () => {
    expect(
      [NAME, '2026-01-01-first-try-index.md', 'README.md', 'index.md'].map(milestoneOfIndex),
    ).toEqual(['0.2.0', 'first-try', null, null]);
  });

  it('sorts by milestone and then by number, not by the date of the plan', () => {
    const files = {
      ...FILES,
      [fileOf(3).replace('01-02', '01-01')]: FILES[fileOf(3)],
      ...older(folderOf([1, '-', '-'])),
    };
    delete files[fileOf(3)];
    expect(read(files).plans.map(({ id }) => id)).toEqual([
      '0.1.0-01',
      ...[1, 2, 3, 4, 5].map((n) => `0.2.0-0${n}`),
    ]);
  });

  it.each([
    ['an unknown dependency', folderOf([1, '#9', '-']), /depends on 0\.2\.0-09, which isn't/],
    [
      'plans that wait for each other',
      folderOf([1, '#3', '-'], [2, '#1', '-'], [3, '#2', '-']),
      /depends on itself: 0\.2\.0-01, 0\.2\.0-03, 0\.2\.0-02, 0\.2\.0-01/,
    ],
    [
      'a number used twice',
      { ...FILES, '2026-01-03-0.2.0-01-other.md': plan([1, '-', '-']) },
      /0\.2\.0-01 is used twice: .*-01-p\.md and .*-01-other\.md/,
    ],
    [
      'a milestone with two indexes',
      { ...FILES, '2026-02-02-0.2.0-index.md': INDEX },
      /0\.2\.0 has two indexes/,
    ],
    [
      'a milestone without an index',
      { ...older(FILES), [fileOf(1)]: plan([1, '-', '-']) },
      /0\.2\.0 has no index/,
    ],
    ['a folder without an index', { 'README.md': '' }, /There is no/],
    ['a file that is neither', { ...FILES, 'notes.md': '' }, /notes\.md: not named/],
  ])('refuses %s', (_, files, message) => {
    expect(() => read(files)).toThrow(message);
  });
});

describe('the index', () => {
  it('is made from the plans, and keeps what is written by hand', () => {
    const { plans } = read(folderOf([1, '-', 'Done'], [2, '#1', '-']));
    const text = renderIndex(INDEX, NAME, plans);
    expect(text).toBe(`# Plans

<!-- plans:table -->

| ID  | Plan                           | Step | Depends on | Implementer | Status |
| --- | ------------------------------ | ---- | ---------- | ----------- | ------ |
| #1  | [P1](2026-01-02-0.2.0-01-p.md) | 1    | -          | Main        | Done   |
| #2  | [P2](2026-01-02-0.2.0-02-p.md) | 1    | #1         | Main        | -      |

<!-- /plans:table -->

Written by hand.

<!-- plans:graph -->

\`\`\`mermaid
graph LR
  subgraph S1[Step 1]
    P1["#1 P1"]
    P2["#2 P2"]
  end
  P1 --> P2
\`\`\`

<!-- /plans:graph -->
`);
    expect(renderIndex(text, NAME, plans)).toBe(text);
  });

  it('has only the plans of its own milestone, and says so when there are none', () => {
    const { plans } = read({ ...FILES, ...older(folderOf([7, '-', '-'])) });
    expect(renderIndex(INDEX, NAME, plans)).not.toContain('#7');
    expect(renderIndex(INDEX, '2026-03-03-0.3.0-index.md', plans)).toContain('No plans yet.');
  });

  it.each([
    ['no place for the table', INDEX.replace('<!-- plans:table -->', '')],
    ['a place that does not end', INDEX.replace('<!-- /plans:graph -->', '')],
    ['two places for the table', INDEX + INDEX],
  ])('refuses an index with %s', (_, text) => {
    expect(() => renderIndex(text, NAME, PLANS)).toThrow(`${NAME}: needs`);
  });

  it('is written only when asked to, and only when it is out of date', () => {
    const root = mkdtempSync(join(tmpdir(), 'ai-tools-index-'));
    try {
      mkdirSync(join(root, PLANS_FOLDER), { recursive: true });
      for (const [name, text] of Object.entries(FILES)) {
        writeFileSync(join(root, PLANS_FOLDER, name), text);
      }
      const index = () => readFileSync(join(root, PLANS_FOLDER, NAME), 'utf8');
      expect(updateIndexes(root).map(({ file }) => file)).toEqual([`${PLANS_FOLDER}/${NAME}`]);
      expect(index()).toBe(INDEX);
      expect(updateIndexes(root, { write: true })).toHaveLength(1);
      expect(index()).toContain('| #5 ');
      expect(updateIndexes(root)).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // Whether they are up to date is not tested, because only master's are.
  it("of this repository can be made, in Prettier's format", async () => {
    const folder = join(ROOT, PLANS_FOLDER);
    const text = (name) => readFileSync(join(folder, name), 'utf8');
    const { indexes, plans } = readFolder(readdirSync(folder), text);
    expect(plans.length).toBeGreaterThan(0);
    const options = await resolveConfig(join(folder, NAME));
    for (const { name } of indexes) {
      const made = renderIndex(text(name), name, plans);
      expect(await check(made, { ...options, parser: 'markdown' })).toBe(true);
    }
  });
});

describe('planStates', () => {
  it('tells which plan a branch claims', () => {
    const claimed = (name) =>
      planStates(PLANS, [branch(name)])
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
    const old = read(
      older(folderOf([1, '-', 'Done'], [2, '-', 'Done'], [3, '-', '-'], [9, '-', 'Done'])),
    ).plans;
    const plans = planStates([...old, ...PLANS], []);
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
    const states = planStates(PLANS, []);
    expect(readyPlans(states).map((p) => [p.number, p.unblocks])).toEqual([
      [2, 2],
      [3, 0],
    ]);
    expect(states.map((p) => p.state)).toEqual(['done', 'ready', 'ready', 'waiting', 'waiting']);
  });

  it('leaves out claimed plans, and keeps a finished plan finished when its branch is left', () => {
    const states = planStates(PLANS, [branch('plan-0.2.0-02-old-name'), branch('plan-0.2.0-01')]);
    expect(states[0].state).toBe('done');
    expect(states[1].state).toBe('in progress');
    expect(readyPlans(states).map((p) => p.number)).toEqual([3]);
  });

  it('counts a skipped dependency as finished', () => {
    const states = planStates(read(folderOf([1, '-', 'Skipped'], [2, '#1', '-'])).plans, []);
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
  const write = (cwd, files) => {
    for (const [name, text] of Object.entries(files)) {
      writeFileSync(join(cwd, PLANS_FOLDER, name), text);
    }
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
    write(first, FILES);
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

  it('reports branches of plans that are not on master', () => {
    git(first, 'push', '--quiet', 'origin', 'master:refs/heads/plan-0.2.0-99');
    expect(readPlans(second).unknown.map(({ name }) => name)).toEqual(['plan-0.2.0-99']);
  });

  it('takes a finished plan from its own file, whatever the index says', () => {
    write(first, { [fileOf(2)]: plan([2, '#1', 'Done']) });
    git(first, 'commit', '--quiet', '-am', 'Finish P2');
    git(first, 'push', '--quiet', 'origin', 'master');
    expect(() => claimPlan(second, '2')).toThrow('is done');
    expect(claimPlan(second, '4').branch).toBe('plan-0.2.0-04');
  });

  it('merges two plans finished at the same time without a conflict', () => {
    for (const number of [2, 3]) {
      const { branch: name } = claimPlan(first, String(number));
      write(first, { [fileOf(number)]: plan([number, '#1', 'Done']) });
      git(first, 'commit', '--quiet', '-am', `Finish P${number}`);
      git(first, 'push', '--quiet', 'origin', name);
    }
    git(second, 'fetch', '--quiet');
    for (const number of [2, 3]) {
      git(second, 'merge', '--quiet', '--no-edit', `origin/plan-0.2.0-0${number}`);
      // As the GitHub Action does after each merge.
      updateIndexes(second, { write: true });
      git(second, 'commit', '--quiet', '-am', 'Update the plan indexes');
    }
    git(second, 'push', '--quiet', 'origin', 'HEAD:master');
    expect(readPlans(first).plans.map(({ state }) => state)).toEqual([
      ...Array(3).fill('done'),
      'ready',
      'waiting',
    ]);
  });

  it('claims a plan of an older milestone by its number when it is the open one', () => {
    write(first, older(folderOf([1, '-', '-'])));
    git(first, 'add', '.');
    git(first, 'commit', '--quiet', '-m', 'Add 0.1.0');
    git(first, 'push', '--quiet', 'origin', 'master');
    expect(claimPlan(second, '1').branch).toBe('plan-0.1.0-01');
  });
});
