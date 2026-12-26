#!/usr/bin/env node
import { resolve } from 'node:path';
import { CHECKS, runChecks, testsFor } from '../lib/check.mjs';
import { main, UsageError } from '../lib/cli.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const JSON_OPTION = { json: { type: 'boolean' } };

function describe({ name, passed, seconds, tests, log, excerpt }) {
  const head = `${passed ? 'passed' : 'FAILED'}  ${name}  ${seconds} s${tests && `  ${tests}`}`;
  return passed
    ? head
    : [head, ...excerpt.map((line) => `    ${line}`), `    Log: ${log}`].join('\n');
}

async function run(checks, json) {
  const results = await runChecks(ROOT, checks, (result) => {
    if (!json) console.log(describe(result));
  });
  if (json) console.log(JSON.stringify(results, null, 2));
  return results.every(({ passed }) => passed) ? 0 : 1;
}

main({
  name: 'check',
  summary: 'Runs lint, the formatting check and the unit tests, and prints only what failed.',
  commands: {
    run: {
      usage: '[<check>...] [--json]',
      summary: `Runs every check, or those named: ${Object.keys(CHECKS).join(', ')}.`,
      help: `Runs what can run at the same time together, and the game tests after that by
themselves. The full output is in tmp/check/<check>.log.`,
      options: JSON_OPTION,
      run({ json }, names) {
        const unknown = names.find((name) => !Object.hasOwn(CHECKS, name));
        if (unknown) throw new UsageError(`Unknown check: ${unknown}`);
        const chosen = Object.keys(CHECKS).filter((name) => !names.length || names.includes(name));
        return run(
          chosen.map((name) => ({ name, ...CHECKS[name] })),
          json,
        );
      },
    },
    test: {
      usage: '<spec or folder>... [--json]',
      summary: 'Runs some unit tests, each with the runner it needs.',
      options: JSON_OPTION,
      run({ json }, paths) {
        if (!paths.length) throw new UsageError('Give a spec or a folder, such as src/app/sound');
        return run(testsFor(ROOT, paths), json);
      },
    },
  },
});
