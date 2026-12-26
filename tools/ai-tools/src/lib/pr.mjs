import { execFileSync } from 'node:child_process';
import { git } from './git.mjs';

/** The most annotations that are shown for a failed check. */
const ANNOTATIONS = 10;

/** Reads a path of GitHub's REST API with `gh`, which knows who the user is. */
export function ghApi(path) {
  try {
    return JSON.parse(
      execFileSync('gh', ['api', path], {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error("GitHub's command-line tool, gh, is not installed", { cause: error });
    }
    throw new Error(`gh api ${path} failed: ${error.stderr?.trim() || error.message}`, {
      cause: error,
    });
  }
}

/** `auxx/clavis-stellarum` from the address of a remote, with HTTPS or SSH. */
export function repositoryOf(url) {
  const match = /[/:]([^/:]+\/[^/:]+?)(\.git)?\/?$/.exec(url);
  if (!match) throw new Error(`Can't read the repository from ${url}`);
  return match[1];
}

/** The number of the pull request of the branch that is checked out, an open one first. */
function numberOfBranch(cwd, repository, api) {
  const branch = git(cwd, 'branch', '--show-current');
  if (!branch) throw new Error('No branch is checked out. Give the number of the pull request');
  const [owner] = repository.split('/');
  const head = encodeURIComponent(`${owner}:${branch}`);
  const found = api(`repos/${repository}/pulls?head=${head}&state=all&per_page=100`);
  const chosen = found.find(({ state }) => state === 'open') ?? found[0];
  if (!chosen) throw new Error(`${branch} has no pull request`);
  return chosen.number;
}

const stateOfRun = ({ status, conclusion }) => {
  if (status !== 'completed') return 'running';
  if (['success', 'neutral'].includes(conclusion)) return 'passed';
  return conclusion === 'skipped' ? 'skipped' : 'failed';
};

const STATUS_STATES = { success: 'passed', pending: 'running', failure: 'failed', error: 'failed' };

/**
 * Everything there is to know before a merge: `{ number, title, url, state, branch, sha,
 * conflicts, checks, preview }`. `state` is `open`, `draft`, `merged` or `closed`. `conflicts` is
 * null while GitHub works it out. Each check is `{ name, state, url, annotations }`, where `state` is
 * `passed`, `failed`, `running` or `skipped`.
 */
export function readPullRequest(cwd, number, api = ghApi) {
  const repository = repositoryOf(git(cwd, 'remote', 'get-url', 'origin'));
  const base = `repos/${repository}`;
  const pull = api(`${base}/pulls/${number ?? numberOfBranch(cwd, repository, api)}`);
  const { sha } = pull.head;
  const runs = [];
  for (let page = 1; ; page++) {
    const found = api(`${base}/commits/${sha}/check-runs?per_page=100&page=${page}`);
    runs.push(...found.check_runs);
    if (!found.check_runs.length || runs.length >= found.total_count) break;
  }
  const { statuses } = api(`${base}/commits/${sha}/status?per_page=100`);
  const checks = [
    ...runs.map((run) => {
      const state = stateOfRun(run);
      const annotations =
        state === 'failed' && run.output?.annotations_count
          ? api(`${base}/check-runs/${run.id}/annotations?per_page=${ANNOTATIONS}`).map(
              ({ path, start_line, message }) => `${path}:${start_line} ${message.trim()}`,
            )
          : [];
      return { name: run.name, state, url: run.html_url, annotations };
    }),
    ...statuses.map(({ context, state, target_url }) => ({
      name: context,
      state: STATUS_STATES[state],
      url: target_url,
      annotations: [],
    })),
  ];
  const preview = checks.find(({ name }) => name.endsWith('/deploy-preview'));
  let { state } = pull;
  if (pull.merged) state = 'merged';
  else if (pull.draft && state === 'open') state = 'draft';
  return {
    number: pull.number,
    title: pull.title,
    url: pull.html_url,
    state,
    branch: pull.head.ref,
    sha,
    conflicts: pull.mergeable === null ? null : !pull.mergeable,
    checks,
    preview: preview?.state === 'passed' ? preview.url : null,
  };
}

/** Whether something has to be fixed: a check failed, or an open pull request has conflicts. */
export function needsWork({ state, conflicts, checks }) {
  const open = state === 'open' || state === 'draft';
  return checks.some((check) => check.state === 'failed') || (open && conflicts === true);
}
