#!/usr/bin/env node
import { resolve } from 'node:path';
import { main, print, UsageError } from '../lib/cli.mjs';
import { duplicates, nextId, readDefinitions, show, takenIds } from '../lib/docs.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');
const JSON_OPTION = { json: { type: 'boolean' } };

main({
  name: 'docs',
  summary: 'Finds decisions, requirements and rules by their ID, and the next free ID.',
  commands: {
    show: {
      usage: '<id>... [--json]',
      summary: 'Prints what the documents say under each ID.',
      help: `An ID is an item, such as D-47.2, AC-APP-005.9 or NF-4.3, or a whole section, such as D-47
or REQ-APP-010. Reads your files, not GitHub.`,
      options: JSON_OPTION,
      run({ json }, ids) {
        if (!ids.length) throw new UsageError('Give an ID, such as D-47.2');
        const found = show(readDefinitions(ROOT), ids);
        print(json, found, () =>
          found.map(({ file, line, text }) => `${file}:${line}\n${text}`).join('\n\n'),
        );
      },
    },
    next: {
      usage: '<section or prefix> [--json]',
      summary: 'Prints the next free ID, counting every branch on GitHub.',
      help: `After D-52 comes the next decision in it, such as D-52.6. After D comes the next section,
such as D-53. AC-APP-010 and REQ-APP work the same way.`,
      options: JSON_OPTION,
      run({ json }, positionals) {
        if (positionals.length !== 1) throw new UsageError('Give one, such as D-52');
        const result = nextId(takenIds(ROOT), positionals[0]);
        print(json, result, () =>
          result.last
            ? `${result.next}\nThe last one is ${result.last}, in ${result.where.join(', ')}.`
            : `${result.next}\nIt is the first one.`,
        );
      },
    },
    check: {
      usage: '[--json]',
      summary: 'Lists the IDs that are defined twice, as after a merge. Exits with 1 if any are.',
      options: JSON_OPTION,
      run({ json }, positionals) {
        if (positionals.length) throw new UsageError(`Unexpected argument: ${positionals[0]}`);
        const found = duplicates(readDefinitions(ROOT));
        print(
          json,
          found,
          () =>
            found.map(({ id, places }) => `${id}: ${places.join(', ')}`).join('\n') ||
            'Every ID is defined once.',
        );
        return found.length ? 1 : 0;
      },
    },
  },
});
