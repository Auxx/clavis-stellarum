#!/usr/bin/env node
import { resolve } from 'node:path';
import { main, print, UsageError } from '../lib/cli.mjs';
import { git } from '../lib/git.mjs';
import { needsWork, readPullRequest } from '../lib/pr.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');

const CONFLICTS = new Map([
  [null, 'GitHub is still working out whether there are conflicts'],
  [true, 'conflicts with its base branch'],
  [false, 'no conflicts'],
]);

function describe(pull, head) {
  const of = (state) => pull.checks.filter((check) => check.state === state);
  const names = (state) => of(state).map(({ name }) => name);
  const open = pull.state === 'open' || pull.state === 'draft';
  return [
    `#${pull.number} ${pull.title}`,
    pull.url,
    `State: ${pull.state}${open ? `, ${CONFLICTS.get(pull.conflicts)}` : ''}`,
    `Commit: ${pull.sha.slice(0, 7)} on ${pull.branch}`,
    ...(head.branch === pull.branch && head.sha !== pull.sha
      ? [`Your files are at ${head.sha.slice(0, 7)}, so this is about another commit.`]
      : []),
    `Preview: ${pull.preview ?? 'not ready'}`,
    `Checks: ${['passed', 'failed', 'running', 'skipped'].map((state) => `${of(state).length} ${state}`).join(', ')}`,
    ...(names('running').length ? [`Running: ${names('running').join(', ')}`] : []),
    ...of('failed').flatMap(({ name, url, annotations }) => [
      `FAILED: ${name}  ${url}`,
      ...annotations.map((line) => `    ${line.split('\n').slice(0, 6).join('\n    ')}`),
    ]),
  ].join('\n');
}

main({
  name: 'pr',
  summary: 'Shows the state of a pull request: checks, conflicts and preview.',
  commands: {
    status: {
      usage: '[<number>] [--json]',
      summary:
        'Shows a pull request, or that of the current branch, with what failed in its checks.',
      help: `Exits with 1 when a check failed or there are conflicts. It looks once and doesn't wait:
checks that still run don't count as failed. Needs gh.`,
      options: { json: { type: 'boolean' } },
      run({ json }, positionals) {
        if (positionals.length > 1 || (positionals[0] && !/^#?\d+$/.test(positionals[0]))) {
          throw new UsageError('Give one number, such as 193');
        }
        const pull = readPullRequest(ROOT, positionals[0]?.replace('#', ''));
        const head = {
          branch: git(ROOT, 'branch', '--show-current'),
          sha: git(ROOT, 'rev-parse', 'HEAD'),
        };
        print(json, pull, () => describe(pull, head));
        return needsWork(pull) ? 1 : 0;
      },
    },
  },
});
