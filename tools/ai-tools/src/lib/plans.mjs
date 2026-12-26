import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './git.mjs';

/** Where the plans and their indexes are. */
export const PLANS_FOLDER = 'docs/plans';

const DATE = String.raw`\d{4}-\d{2}-\d{2}`;
const INDEX_NAME = new RegExp(`^${DATE}-(.+)-index\\.md$`);
const PLAN_NAME = new RegExp(`^${DATE}-(.+)-(\\d{2,})-[a-z0-9-]+\\.md$`);

const HEADER = ['Status', 'Step', 'Depends on', 'Implementer', 'Covers', 'Issue'];
const FINISHED = ['Done', 'Skipped'];
const OPEN = '-';

const linesOf = (text) => text.replaceAll('\r\n', '\n').split('\n');

const cellsOf = (line) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());

/** The milestone of an index file: `0.2.0` for `2026-12-23-0.2.0-index.md`, else null. */
export function milestoneOfIndex(name) {
  return INDEX_NAME.exec(name)?.[1] ?? null;
}

/** The id of a plan in all milestones, as in its file name: `0.2.0-01`. */
const idOf = (milestone, number) => `${milestone}-${String(number).padStart(2, '0')}`;

/**
 * Reads the title and the table at the top of the plan file `name`:
 * `{ id, milestone, number, title, file, step, dependsOn, implementer, finished }`, where
 * `id` is `0.2.0-01`, `dependsOn` holds such ids and `finished` is `Done`, `Skipped` or
 * null. Throws on anything it doesn't understand, so that a change of format can't hide
 * a plan.
 */
export function parsePlan(text, name) {
  const file = `${PLANS_FOLDER}/${name}`;
  const named = PLAN_NAME.exec(name);
  if (!named) {
    throw new Error(`${file}: not named <date>-<milestone>-<ID>-<name>.md`);
  }
  const milestone = named[1];
  const number = Number(named[2]);
  const id = idOf(milestone, number);
  const lines = linesOf(text);
  const heading = `# Plan ${id}: `;
  const title = lines[0].startsWith(heading) ? lines[0].slice(heading.length).trim() : '';
  if (!title) {
    throw new Error(`${file}: the first line is not "${heading}<title>"`);
  }
  // They would break the link or the graph in the index.
  if (/[[\]|"]/.test(title)) {
    throw new Error(`${file}: the title can't have [, ], | or " in it`);
  }
  if (lines[2] === undefined || cellsOf(lines[2]).join() !== HEADER.join()) {
    throw new Error(`${file}:3: no table with the columns ${HEADER.join(', ')}`);
  }
  const cells = cellsOf(lines[4] ?? '');
  if (cells.length !== HEADER.length || lines[5]?.startsWith('|')) {
    throw new Error(`${file}:5: the table needs one row with ${HEADER.length} cells`);
  }
  const [status, step, depends, implementer] = cells;
  if (status !== OPEN && !FINISHED.includes(status)) {
    throw new Error(`${file}:5: status "${status}" is not ${OPEN}, ${FINISHED.join(' or ')}`);
  }
  if (!/^\d+$/.test(step)) {
    throw new Error(`${file}:5: step "${step}" is not a number`);
  }
  if (depends !== '-' && !/^#\d+( #\d+)*$/.test(depends)) {
    throw new Error(`${file}:5: can't read the dependencies "${depends}"`);
  }
  return {
    id,
    milestone,
    number,
    title,
    file,
    step: Number(step),
    dependsOn: (depends.match(/\d+/g) ?? []).map((other) => idOf(milestone, Number(other))),
    implementer,
    finished: status === OPEN ? null : status,
  };
}

/** Throws if a plan depends on one that isn't there, or on itself through others. */
function checkDependencies(plans) {
  const byId = new Map(plans.map((plan) => [plan.id, plan]));
  const checked = new Set();
  const check = (plan, path) => {
    if (path.includes(plan.id)) {
      throw new Error(`${plan.file}: depends on itself: ${[...path, plan.id].join(', ')}`);
    }
    if (checked.has(plan.id)) return;
    for (const id of plan.dependsOn) {
      const other = byId.get(id);
      if (!other) throw new Error(`${plan.file}: depends on ${id}, which isn't there`);
      check(other, [...path, plan.id]);
    }
    checked.add(plan.id);
  };
  for (const plan of plans) check(plan, []);
}

/**
 * Reads every plan of a plans folder with the files `names`, whose text `read(name)` gives.
 * Returns `{ indexes: [{ name, milestone }], plans }`, the oldest milestone first and its plans
 * by number. Throws if the files don't fit together.
 */
export function readFolder(names, read) {
  const files = names.filter((name) => name !== 'README.md').sort();
  const indexes = files
    .filter(milestoneOfIndex)
    .map((name) => ({ name, milestone: milestoneOfIndex(name) }));
  if (!indexes.length) {
    throw new Error(`There is no <date>-<milestone>-index.md in ${PLANS_FOLDER}`);
  }
  const order = indexes.map(({ milestone }) => milestone);
  const twice = order.find((milestone, i) => order.indexOf(milestone) !== i);
  if (twice) {
    throw new Error(`${PLANS_FOLDER}: milestone ${twice} has two indexes`);
  }
  const plans = files
    .filter((name) => !milestoneOfIndex(name))
    .map((name) => parsePlan(read(name), name));
  const byId = new Map();
  for (const plan of plans) {
    if (!order.includes(plan.milestone)) {
      throw new Error(`${plan.file}: milestone ${plan.milestone} has no index`);
    }
    if (byId.has(plan.id)) {
      throw new Error(`${plan.id} is used twice: ${byId.get(plan.id).file} and ${plan.file}`);
    }
    byId.set(plan.id, plan);
  }
  checkDependencies(plans);
  plans.sort(
    (a, b) => order.indexOf(a.milestone) - order.indexOf(b.milestone) || a.number - b.number,
  );
  return { indexes, plans };
}

/** A Markdown table as Prettier formats it. */
function markdownTable(rows) {
  const widths = rows[0].map((_, i) => Math.max(3, ...rows.map((row) => row[i].length)));
  const line = (cells, fill) =>
    `| ${cells.map((cell, i) => cell.padEnd(widths[i], fill)).join(' | ')} |`;
  const [header, ...rest] = rows.map((row) => line(row, ' '));
  return [
    header,
    line(
      rows[0].map(() => ''),
      '-',
    ),
    ...rest,
  ].join('\n');
}

const numberOf = (id) => Number(id.slice(id.lastIndexOf('-') + 1));

function indexTable(plans) {
  if (!plans.length) return 'No plans yet.';
  return markdownTable([
    ['ID', 'Plan', 'Step', 'Depends on', 'Implementer', 'Status'],
    ...plans.map((plan) => [
      `#${plan.number}`,
      `[${plan.title}](${plan.file.slice(PLANS_FOLDER.length + 1)})`,
      String(plan.step),
      plan.dependsOn.map((id) => `#${numberOf(id)}`).join(' ') || '-',
      plan.implementer,
      plan.finished ?? OPEN,
    ]),
  ]);
}

function dependencyGraph(plans) {
  if (!plans.length) return 'No plans yet.';
  const steps = [...new Set(plans.map(({ step }) => step))].sort((a, b) => a - b);
  return [
    '```mermaid',
    'graph LR',
    ...steps.flatMap((step) => [
      `  subgraph S${step}[Step ${step}]`,
      ...plans
        .filter((plan) => plan.step === step)
        .map((plan) => `    P${plan.number}["#${plan.number} ${plan.title}"]`),
      '  end',
    ]),
    ...plans.flatMap((plan) =>
      plan.dependsOn.map((id) => `  P${numberOf(id)} --> P${plan.number}`),
    ),
    '```',
  ].join('\n');
}

/**
 * The index `name` with the text `text`, with its table and graph made again from `plans`.
 * What people write around them stays. Each stands between two comments:
 * `<!-- plans:table -->` and `<!-- /plans:table -->`, and the same for `graph`.
 */
export function renderIndex(text, name, plans) {
  const own = plans.filter((plan) => plan.milestone === milestoneOfIndex(name));
  const sections = { table: indexTable(own), graph: dependencyGraph(own) };
  let result = linesOf(text).join('\n');
  for (const [section, content] of Object.entries(sections)) {
    const [start, end] = [`<!-- plans:${section} -->`, `<!-- /plans:${section} -->`];
    const parts = result.split(start);
    const after = parts[1]?.split(end);
    if (parts.length !== 2 || after.length !== 2) {
      throw new Error(`${PLANS_FOLDER}/${name}: needs ${start} and then ${end}, once`);
    }
    result = `${parts[0]}${start}\n\n${content}\n\n${end}${after[1]}`;
  }
  return result;
}

/**
 * The indexes in the working tree of `cwd` that don't match its plans:
 * `[{ file, before, after }]`. With `write`, it also writes them.
 */
export function updateIndexes(cwd, { write = false } = {}) {
  const folder = join(cwd, PLANS_FOLDER);
  const read = (name) => readFileSync(join(folder, name), 'utf8');
  const { indexes, plans } = readFolder(readdirSync(folder), read);
  const changed = indexes
    .map(({ name }) => {
      const before = linesOf(read(name)).join('\n');
      return { file: `${PLANS_FOLDER}/${name}`, before, after: renderIndex(before, name, plans) };
    })
    .filter(({ before, after }) => before !== after);
  if (write) {
    for (const { file, after } of changed) writeFileSync(join(cwd, file), after);
  }
  return changed;
}

/** The branch that claims a plan: `plan-0.2.0-01`. */
export const branchOf = ({ id }) => `plan-${id}`;

/** Whether a branch claims a plan: `plan-0.2.0-01`, also with a name after it. */
const claims = (branch, plan) =>
  branch === branchOf(plan) || branch.startsWith(`${branchOf(plan)}-`);

/**
 * Adds to each plan its `claims` (branches), the unfinished plans it is
 * `waitingFor`, how many unfinished plans it `unblocks` directly or through
 * others, and its `state`: `done`, `skipped`, `in progress`, `waiting` or `ready`.
 */
export function planStates(plans, branches) {
  const byId = new Map(plans.map((plan) => [plan.id, plan]));
  const needs = (plan, id) =>
    plan.dependsOn.some((dependency) => dependency === id || needs(byId.get(dependency), id));
  return plans.map((plan) => {
    const claimedBy = branches.filter(({ name }) => claims(name, plan));
    const waitingFor = plan.dependsOn.filter((id) => !byId.get(id).finished);
    const unblocks = plans.filter((other) => !other.finished && needs(other, plan.id)).length;
    let state = 'ready';
    if (plan.finished) {
      state = plan.finished.toLowerCase();
    } else if (claimedBy.length) {
      state = 'in progress';
    } else if (waitingFor.length) {
      state = 'waiting';
    }
    return { ...plan, claims: claimedBy, waitingFor, unblocks, state };
  });
}

/**
 * The plans that can start now, the ones that unblock the most work first, and otherwise in
 * the order of the indexes.
 */
export function readyPlans(states) {
  return states.filter((plan) => plan.state === 'ready').sort((a, b) => b.unblocks - a.unblocks);
}

/** Reads every plan on `origin/master`, not in the working tree. */
function readMaster(cwd) {
  const names = git(cwd, 'ls-tree', '--name-only', `origin/master:${PLANS_FOLDER}`).split('\n');
  return readFolder(names, (name) => git(cwd, 'show', `origin/master:${PLANS_FOLDER}/${name}`));
}

/** Fetches `master` and the plan branches, and returns the state of every plan. */
export function readPlans(cwd) {
  git(
    cwd,
    'fetch',
    '--quiet',
    '--prune',
    'origin',
    '+refs/heads/master:refs/remotes/origin/master',
    '+refs/heads/plan-*:refs/remotes/origin/plan-*',
  );
  const refs = git(
    cwd,
    'for-each-ref',
    '--format=%(refname:lstrip=3)%00%(objectname)%00%(authorname)%00%(committerdate:iso-strict)%00%(subject)',
    'refs/remotes/origin/plan-*',
  );
  const branches = refs
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name, sha, author, date, subject] = line.split('\0');
      return { name, sha, author, date, subject };
    });
  const plans = planStates(readMaster(cwd).plans, branches);
  const unknown = branches.filter(({ name }) => !plans.some((plan) => claims(name, plan)));
  return { plans, unknown };
}

/**
 * The plan that a person means by `0.2.0-01`, or by `1` or `#01`. A number alone is the plan
 * that isn't finished yet. Throws if several milestones have one.
 */
export function findPlan(plans, text) {
  const short = /^#?0*(\d+)$/.exec(text);
  if (!short) {
    const plan = plans.find(({ id }) => id === text);
    if (plan) return plan;
    throw new Error(`There is no plan ${text} in ${PLANS_FOLDER} on master`);
  }
  const matches = plans.filter(({ number }) => number === Number(short[1]));
  const open = matches.filter(({ finished }) => !finished);
  const candidates = open.length ? open : matches;
  if (!candidates.length) {
    throw new Error(`There is no plan ${text} in ${PLANS_FOLDER} on master`);
  }
  if (candidates.length > 1) {
    throw new Error(`Say which plan ${text}: ${candidates.map(({ id }) => id).join(' or ')}`);
  }
  return candidates[0];
}

function whyNotReady(plan) {
  if (plan.state === 'in progress') {
    const claims = plan.claims.map(({ name, author, date }) => `${name} (${author}, ${date})`);
    return `is already claimed by ${claims.join(' and ')}`;
  }
  if (plan.state === 'waiting') {
    return `is waiting for ${plan.waitingFor.join(', ')}`;
  }
  return `is ${plan.state}`;
}

/**
 * Creates the plan's branch on GitHub. Returns false if another agent was
 * first. The random line gives every claim its own commit: without it, two
 * agents with the same name could make the same commit in the same second, and
 * both pushes would succeed. The empty lease makes git refuse if the branch exists.
 */
function pushClaim(cwd, plan, branch) {
  const ref = `refs/heads/${branch}`;
  const sha = git(
    cwd,
    'commit-tree',
    'origin/master^{tree}',
    '-p',
    'origin/master',
    '-m',
    `Claim plan ${plan.id}: ${plan.title}`,
    '-m',
    `Claim: ${randomUUID()}`,
  );
  try {
    git(cwd, 'push', '--quiet', `--force-with-lease=${ref}:`, 'origin', `${sha}:${ref}`);
    return sha;
  } catch (error) {
    // The connection can also drop after GitHub accepted the push, so look.
    const remote = git(cwd, 'ls-remote', 'origin', ref).split('\t')[0];
    if (remote === sha) {
      return sha;
    }
    if (remote) {
      return false;
    }
    throw error;
  }
}

/**
 * Claims plan `id`, or the best ready plan when `id` is undefined, and switches
 * to its new branch. When another agent takes the best plan first, it tries the
 * next one. Returns `{ plan, branch }`.
 */
export function claimPlan(cwd, id) {
  if (git(cwd, 'status', '--porcelain', '--untracked-files=no')) {
    throw new Error('There are uncommitted changes. Commit them before claiming a plan');
  }
  const { plans } = readPlans(cwd);
  const chosen = id === undefined ? undefined : findPlan(plans, id);
  if (chosen && chosen.state !== 'ready') {
    throw new Error(`Plan ${chosen.id} ${whyNotReady(chosen)}`);
  }
  const candidates = chosen ? [chosen] : readyPlans(plans);
  for (const plan of candidates) {
    const branch = branchOf(plan);
    if (git(cwd, 'branch', '--list', branch)) {
      throw new Error(
        `There is a local branch ${branch} that isn't on GitHub. Push, rename or delete it first`,
      );
    }
    const sha = pushClaim(cwd, plan, branch);
    if (sha) {
      git(cwd, 'switch', '--quiet', '--no-track', '-c', branch, sha);
      git(cwd, 'config', `branch.${branch}.remote`, 'origin');
      git(cwd, 'config', `branch.${branch}.merge`, `refs/heads/${branch}`);
      return { plan, branch };
    }
  }
  throw new Error(
    chosen ? `Another agent has just claimed plan ${chosen.id}` : 'No plan is ready to start',
  );
}

/**
 * Deletes the plan's branch on GitHub, so that the plan can be claimed again.
 * Refuses if the branch holds work that isn't on `master`, unless `force` is set.
 * Returns the deleted branch, whose `sha` can bring it back.
 */
export function releasePlan(cwd, id, { force = false } = {}) {
  const plan = findPlan(readPlans(cwd).plans, id);
  if (plan.claims.length !== 1) {
    throw new Error(
      plan.claims.length
        ? `Plan ${plan.id} has several branches, delete the right one by hand: ${plan.claims.map(({ name }) => name).join(', ')}`
        : `Plan ${plan.id} isn't claimed`,
    );
  }
  const [claim] = plan.claims;
  const work = git(cwd, 'log', '--no-merges', '--format=%h %s', `origin/master..${claim.sha}`)
    .split('\n')
    .filter((line) => line && !/^\w+ Claim plan \S+: /.test(line));
  if (work.length && !force) {
    throw new Error(
      `${claim.name} has commits that aren't on master. Rerun with --force to delete them:\n${work.join('\n')}`,
    );
  }
  const ref = `refs/heads/${claim.name}`;
  try {
    git(cwd, 'push', '--quiet', `--force-with-lease=${ref}:${claim.sha}`, 'origin', `:${ref}`);
  } catch (error) {
    throw new Error(
      `${claim.name} was not deleted. Cloud sessions can't delete branches: ask the user to delete it on the repository's Branches page on GitHub.\n${error.message}`,
      { cause: error },
    );
  }
  return claim;
}
