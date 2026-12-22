import { randomUUID } from 'node:crypto';
import { git } from './git.mjs';

/** The plan index, read from `origin/master` rather than from the working tree. */
export const INDEX = 'docs/plans/README.md';

const HEADER = ['ID', 'Plan', 'Step', 'Depends on', 'Implementer', 'Status'];
const FINISHED = ['Done', 'Skipped'];
const OPEN = '-';

const cellsOf = (line) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());

/**
 * Reads the index table: `[{ id, title, file, dependsOn, implementer, finished }]`,
 * where `finished` is `Done`, `Skipped` or null. Throws on anything it doesn't
 * understand, so that a change of format can't hide a plan.
 */
export function parseIndex(text) {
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
    const id = /^#(\d+)$/.exec(idCell)?.[1];
    const link = /^\[(.+)\]\((.+\.md)\)(.*)$/.exec(planCell);
    if (cells.length !== HEADER.length || !id || !link) {
      throw new Error(`${where}: not a plan row: ${lines[i]}`);
    }
    if (dependsCell !== '-' && !/^#\d+( #\d+)*$/.test(dependsCell)) {
      throw new Error(`${where}: can't read the dependencies "${dependsCell}"`);
    }
    if (status !== OPEN && !FINISHED.includes(status)) {
      throw new Error(`${where}: status "${status}" is not ${OPEN}, ${FINISHED.join(' or ')}`);
    }
    plans.push({
      id: Number(id),
      title: link[1] + link[3],
      file: `docs/plans/${link[2]}`,
      dependsOn: (dependsCell.match(/\d+/g) ?? []).map(Number),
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
      throw new Error(
        `${INDEX}: #${plan.id} depends on #${unknown.join(', #')}, which isn't there`,
      );
    }
  }
  return plans;
}

/** The plan a branch claims: 26 for `plan-26` and for `plan-26-building-sprites`, else null. */
export function planOfBranch(branch) {
  const match = /^plan-0*([1-9]\d*)(?:-.*)?$/.exec(branch);
  return match && Number(match[1]);
}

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
    const claims = branches.filter(({ name }) => planOfBranch(name) === plan.id);
    const waitingFor = plan.dependsOn.filter((id) => !byId.get(id).finished);
    const unblocks = plans.filter((other) => !other.finished && needs(other, plan.id)).length;
    let state = 'ready';
    if (plan.finished) {
      state = plan.finished.toLowerCase();
    } else if (claims.length) {
      state = 'in progress';
    } else if (waitingFor.length) {
      state = 'waiting';
    }
    return { ...plan, claims, waitingFor, unblocks, state };
  });
}

/** The plans that can start now, the ones that unblock the most work first. */
export function readyPlans(states) {
  return states
    .filter((plan) => plan.state === 'ready')
    .sort((a, b) => b.unblocks - a.unblocks || a.id - b.id);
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
  const plans = planStates(parseIndex(git(cwd, 'show', `origin/master:${INDEX}`)), branches);
  const known = new Set(plans.map((plan) => plan.id));
  const unknown = branches.filter(({ name }) => {
    const id = planOfBranch(name);
    return id !== null && !known.has(id);
  });
  return { plans, unknown };
}

function find(plans, id) {
  const plan = plans.find((candidate) => candidate.id === id);
  if (!plan) {
    throw new Error(`There is no plan #${id} in ${INDEX} on master`);
  }
  return plan;
}

function whyNotReady(plan) {
  if (plan.state === 'in progress') {
    const claims = plan.claims.map(({ name, author, date }) => `${name} (${author}, ${date})`);
    return `is already claimed by ${claims.join(' and ')}`;
  }
  if (plan.state === 'waiting') {
    return `is waiting for #${plan.waitingFor.join(', #')}`;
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
    `Claim plan #${plan.id}: ${plan.title}`,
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
  if (id !== undefined) {
    const plan = find(plans, id);
    if (plan.state !== 'ready') {
      throw new Error(`Plan #${id} ${whyNotReady(plan)}`);
    }
  }
  const candidates = id === undefined ? readyPlans(plans) : [find(plans, id)];
  for (const plan of candidates) {
    const branch = `plan-${plan.id}`;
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
    id === undefined ? 'No plan is ready to start' : `Another agent has just claimed plan #${id}`,
  );
}

/**
 * Deletes the plan's branch on GitHub, so that the plan can be claimed again.
 * Refuses if the branch holds work that isn't on `master`, unless `force` is set.
 * Returns the deleted branch, whose `sha` can bring it back.
 */
export function releasePlan(cwd, id, { force = false } = {}) {
  const plan = find(readPlans(cwd).plans, id);
  if (plan.claims.length !== 1) {
    throw new Error(
      plan.claims.length
        ? `Plan #${id} has several branches, delete the right one by hand: ${plan.claims.map(({ name }) => name).join(', ')}`
        : `Plan #${id} isn't claimed`,
    );
  }
  const [claim] = plan.claims;
  const work = git(cwd, 'log', '--no-merges', '--format=%h %s', `origin/master..${claim.sha}`)
    .split('\n')
    .filter((line) => line && !/^\w+ Claim plan #\d+: /.test(line));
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
