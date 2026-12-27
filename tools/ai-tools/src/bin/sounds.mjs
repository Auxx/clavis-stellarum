#!/usr/bin/env node
import { resolve } from 'node:path';
import { main, print, table, UsageError } from '../lib/cli.mjs';
import { makeTiksSounds } from '../lib/sounds.mjs';

const ROOT = resolve(import.meta.dirname, '../../../..');

main({
  name: 'sounds',
  summary: 'Makes the sounds of the game that come from a library.',
  commands: {
    tiks: {
      usage: '[--write] [--json]',
      summary: 'Plays the sounds of buttons and notifications with Tiks, and saves them as files.',
      help: `Prints how loud and long each file is. With --write, they replace those in src/sounds/.
The theme, and the loudness of each sound, are in tools/ai-tools/src/lib/sounds.mjs. Needs ffmpeg.`,
      options: { write: { type: 'boolean' }, json: { type: 'boolean' } },
      async run({ write, json }, positionals) {
        if (positionals.length) throw new UsageError('It makes all sounds, so give no name');
        const sounds = await makeTiksSounds(ROOT, write);
        print(json, sounds, () =>
          [
            table([
              ['File', 'Tiks', 'Loudness', 'Peak', 'ms'],
              ...sounds.map(({ name, plays, loudness, peak, ms }) => [
                `${name}.mp3`,
                plays,
                loudness.toFixed(3),
                peak.toFixed(3),
                Math.round(ms),
              ]),
            ]),
            write ? 'Saved in src/sounds/.' : 'Nothing is saved without --write.',
          ].join('\n'),
        );
      },
    },
  },
});
