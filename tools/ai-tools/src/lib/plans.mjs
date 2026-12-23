import { randomUUID } from 'node:crypto';
import { git } from './git.mjs';

/** Where the plans and their indexes are, read from `origin/master`, not from the working tree. */
export const PLANS_FOLDER = 'docs/plans';

const DATE = String.raw`\d{4}-\d{2}-\d{2}`;
const INDEX_NAME = new RegExp(`^${DATE}-(.+)-index\\.md$`);
const PLAN_NAME = new RegExp(`^${DATE}-(.+)-(\\d{2,})-[a-z0-9-]+\\.md$`);

const HEADER = ['ID', 'Plan', 'Step', 'Depends on', 'Implementer', 'Status'];
const FINISHED = ['Done', 'Skipped'];
const OPEN = '-';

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
 * Reads the table of the index file `name`:
 * `[{ id, milestone, number, title, file, dependsOn, implementer, finished }]`, where
 * `id` is `0.2.0-01`, `dependsOn` holds such ids and `finished` is `Done`, `Skipped` or
 * null. Throws on anything it doesn't understand, so that a change of format can't hide
 * a plan.
 */
export function parseIndex(text, name) {
  const INDEX = `${PLANS_FOLDER}/${name}`;
  const milestone = milestoneOfIndex(name);
  if (!milestone) {
    throw new Error(`${INDEX}: not named <date>-<milestone>-index.md`);
  }
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const start = lines.findIndex(
    (line) => line.startsWith('|') && cellsOf(line).join() === HEADER.join(),
  );
  if (start < 0) {
    throw new Error(`${INDEX}: no table with the columns ${HEADER.join(', ')}`);
  }
  const plans = [];
  for (let i = start + 2; lines[i]?.startsWith('|'); i++) {
    const where = `${INDEX}:${i + 1}`;
    const cells = cellsOf(lines[i]);
    const [idCell, planCell, , dependsCell, implementer, status] = cells;
    const number = Number(/^#(\d+)$/.exec(idCell)?.[1]);
    const link = /^\[(.+)\]\((.+\.md)\)(.*)$/.exec(planCell);
    if (cells.length !== HEADER.length || !number || !link) {
      throw new Error(`${where}: not a plan row: ${lines[i]}`);
    }
    if (dependsCell !== '-' && !/^#\d+( #\d+)*$/.test(dependsCell)) {
      throw new Error(`${where}: can't read the dependencies "${dependsCell}"`);
    }
    if (status !== OPEN && !FINISHED.includes(status)) {
      throw new Error(`${where}: status "${status}" is not ${OPEN}, ${FINISHED.join(' or ')}`);
    }
    const named = PLAN_NAME.exec(link[2]);
    if (named?.[1] !== milestone || Number(named[2]) !== number) {
      throw new Error(
        `${where}: "${link[2]}" is not named <date>-${idOf(milestone, number)}-<name>.md`,
      );
    }
    plans.push({
      id: idOf(milestone, number),
      milestone,
      number,
      title: link[1] + link[3],
      file: `${PLANS_FOLDER}/${link[2]}`,
      dependsOn: (dependsCell.match(/\d+/g) ?? []).map((other) => idOf(milestone, Number(other))),
      implementer,
      finished: status === OPEN ? null : status,
    });
  }
  const ids = new Set(plans.map((plan) => plan.id));
  if (ids.size !== plans.length) {
    throw new Error(`${INDEX}: a plan number is used twice`);
  }
  for (const plan of plans) {
    const unknown = plan.dependsOn.filter((id) => !ids.has(id));
    if (unknown.length) {
      throw new Error(`${INDEX}: ${plan.id} depends on ${unknown.join(', ')}, which isn't there`);
    }
  }
  return plans;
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

/** Reads every index on `origin/master`, the oldest first. */
function readIndexes(cwd) {
  const names = git(cwd, 'ls-tree', '--name-only', `origin/master:${PLANS_FOLDER}`)
    .split('\n')
    .filter((name) => name.endsWith('index.md'))
    .sort();
  if (!names.length) {
    throw new Error(`There is no <date>-<milestone>-index.md in ${PLANS_FOLDER} on master`);
  }
  const milestones = names.map(milestoneOfIndex);
  const twice = milestones.find((milestone, i) => milestones.indexOf(milestone) !== i);
  if (twice) {
    throw new Error(`${PLANS_FOLDER}: milestone ${twice} has two indexes`);
  }
  return names.flatMap((name) =>
    parseIndex(git(cwd, 'show', `origin/master:${PLANS_FOLDER}/${name}`), name),
  );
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
  const plans = planStates(readIndexes(cwd), branches);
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
