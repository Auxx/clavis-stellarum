#!/usr/bin/env node
import { resolve } from 'node:path';
import { main, print, UsageError } from '../lib/cli.mjs';
import { parseStep, SIZES, takeShots } from '../lib/shots.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');

main({
  name: 'shots',
  summary: 'Takes pictures of the game in Chromium, on a phone and a desktop.',
  commands: {
    take: {
      usage: '<play test or path> [--size <size>]... [--step <step>]... [options]',
      summary: 'Opens a mission, a play test or a path, does the steps and takes the pictures.',
      help: `The first argument is a name in the play test list, such as collateral or stress, or a
path, such as / for the start screen.

  --size <size>   ${Object.keys(SIZES).join(', ')}. Can be repeated. All of them by default.
  --step <step>   What to do first. Can be repeated, and they run in order:
                    click:<test ID>   click the element with this data-testid
                    key:<key>         press a key, such as Escape
                    at:<x>,<y>        click a place, as parts of the width and height: at:0.5,0.5
                    wait:<ms>         wait
                    skip:<ms>         let the game run that long, faster than it takes
  --choose <card> Press a card in the dialog before a mission, such as clinic. Can be repeated.
  --gif <seconds> Film that long instead, as a GIF. Needs ffmpeg.
  --debug         Open it with the debug tools.
  --url <url>     Where the game is. http://localhost:4200 by default.
  --out <folder>  A folder in tmp/. tmp/shots by default.

It uses the development server that is running, or starts one and stops it afterwards. Exits
with 1 if the page reports an error.`,
      options: {
        size: { type: 'string', multiple: true },
        step: { type: 'string', multiple: true },
        choose: { type: 'string', multiple: true },
        gif: { type: 'string' },
        debug: { type: 'boolean' },
        url: { type: 'string', default: 'http://localhost:4200' },
        out: { type: 'string', default: 'tmp/shots' },
        json: { type: 'boolean' },
      },
      async run({ size, step = [], gif, json, ...options }, positionals) {
        if (positionals.length !== 1) throw new UsageError('Give one play test or path');
        const sizes = [...new Set(size ?? Object.keys(SIZES))];
        const unknown = sizes.find((name) => !Object.hasOwn(SIZES, name));
        if (unknown) throw new UsageError(`Unknown size: ${unknown}`);
        if (gif !== undefined && !(Number(gif) > 0 && Number(gif) <= 60)) {
          throw new UsageError('A GIF lasts up to 60 seconds');
        }
        const result = await takeShots(ROOT, {
          ...options,
          target: positionals[0],
          sizes,
          steps: step.map(parseStep),
          gif: gif && Number(gif),
        });
        print(json, result, () =>
          [...result.files, ...result.errors.map((error) => `Error in the page: ${error}`)].join(
            '\n',
          ),
        );
        return result.errors.length ? 1 : 0;
      },
    },
  },
});
