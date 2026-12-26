#!/usr/bin/env node
import { resolve } from 'node:path';
import { main, print, table, UsageError } from '../lib/cli.mjs';
import { claimPlan, readPlans, readyPlans, releasePlan, updateIndexes } from '../lib/plans.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const JSON_OPTION = { json: { type: 'boolean' } };

/** The plan in `0.2.0-01`, `1` or `#1`; undefined when there is none and it is optional. */
function planId(positionals, { optional = false } = {}) {
  if (optional && !positionals.length) {
    return undefined;
  }
  if (positionals.length !== 1 || !/^(#?\d+|\S+-\d{2,})$/.test(positionals[0])) {
    throw new UsageError('Give one plan, such as 0.2.0-01');
  }
  return positionals[0];
}

function noArguments(positionals) {
  if (positionals.length) {
    throw new UsageError(`Unexpected argument: ${positionals[0]}`);
  }
}

const section = (title, rows) => (rows.length > 1 ? [title, table(rows), ''] : []);

/** The lines that only one of the two texts has, as in a diff. */
function changedLines(before, after) {
  const [old, now] = [before.split('\n'), after.split('\n')];
  return [
    ...old.filter((line) => !now.includes(line)).map((line) => `- ${line}`),
    ...now.filter((line) => !old.includes(line)).map((line) => `+ ${line}`),
  ];
}

function describe({ plans, unknown }) {
  const claimed = plans.filter((plan) => plan.state === 'in progress');
  const leftovers = plans.filter((plan) => plan.finished).flatMap((plan) => plan.claims);
  const finished = plans.filter((plan) => plan.finished);
  return [
    ...section('In progress', [
      ['plan', 'title', 'branch', 'by', 'last commit', ''],
      ...claimed.flatMap((plan) =>
        plan.claims.map((c) => [plan.id, plan.title, c.name, c.author, c.date, c.subject]),
      ),
    ]),
    ...section('Ready to start, best first', [
      ['plan', 'title', 'implementer', 'unblocks'],
      ...readyPlans(plans).map((p) => [p.id, p.title, p.implementer, p.unblocks]),
    ]),
    ...section('Waiting', [
      ['plan', 'title', 'for'],
      ...plans
        .filter((plan) => plan.state === 'waiting')
        .map((p) => [p.id, p.title, p.waitingFor.join(' ')]),
    ]),
    `${finished.length} of ${plans.length} plans are finished.`,
    ...leftovers.map(({ name }) => `Leftover branch of a finished plan: ${name}`),
    ...unknown.map(({ name }) => `Branch of a plan that isn't on master: ${name}`),
  ].join('\n');
}

main({
  name: 'plans',
  summary: 'Shows which implementation plans are in progress or ready, and claims one to work on.',
  commands: {
    list: {
      usage: '[--json]',
      summary: 'Lists the plans in progress, ready to start and waiting for other plans.',
      options: JSON_OPTION,
      run(options, positionals) {
        noArguments(positionals);
        const result = readPlans(ROOT);
        print(options.json, result, () => describe(result));
      },
    },
    claim: {
      usage: '[<plan>] [--json]',
      summary: 'Claims a plan, or the best ready one, on GitHub and switches to its branch.',
      help: `Pushes the branch plan-<plan>, such as plan-0.2.0-01, with one empty commit, so that every other
agent sees the plan is taken. Exits with 1, and claims nothing, when the plan is
taken or not ready, or when there are uncommitted changes.`,
      options: JSON_OPTION,
      run(options, positionals) {
        const { plan, branch } = claimPlan(ROOT, planId(positionals, { optional: true }));
        print(options.json, { id: plan.id, title: plan.title, file: plan.file, branch }, () =>
          [
            `Claimed plan ${plan.id}: ${plan.title}`,
            `Plan: ${plan.file}`,
            `Implementer: ${plan.implementer}`,
            `Now on branch ${branch}. Push the work there.`,
          ].join('\n'),
        );
      },
    },
    release: {
      usage: '<plan> [--force]',
      summary: "Drops a claim by deleting the plan's branch on GitHub.",
      help: `Refuses when the branch has commits that aren't on master; --force deletes them.
Ask the user first unless the claim is your own.`,
      options: { force: { type: 'boolean' } },
      run(options, positionals) {
        const { name, sha } = releasePlan(ROOT, planId(positionals), { force: options.force });
        console.log(
          `Deleted ${name} on GitHub (it was at ${sha}). A local ${name} branch, if any, is kept.`,
        );
      },
    },
    index: {
      usage: '[--write]',
      summary: 'Shows what is out of date in the indexes, and with --write makes them again.',
      help: `Makes the table and the graph of every index from the plan files in the working tree.
On master a GitHub Action does this after every change. Don't commit the result on
another branch, because that is what makes pull requests conflict.`,
      options: { write: { type: 'boolean' } },
      run({ write }, positionals) {
        noArguments(positionals);
        const changed = updateIndexes(ROOT, { write });
        const lines = changed.flatMap(({ file, before, after }) => [
          `${file} ${write ? 'was updated' : 'is out of date'}:`,
          ...changedLines(before, after),
        ]);
        console.log(lines.join('\n') || 'Every index is up to date.');
      },
    },
  },
});
