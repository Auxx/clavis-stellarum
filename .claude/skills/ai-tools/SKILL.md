---
name: ai-tools
description: |
  Ready-made command-line tools for jobs that would otherwise need a throwaway
  script: seeing which implementation plans are in progress or ready and
  claiming one, running lint and unit tests with short output, taking
  screenshots or a GIF of the game, making the sounds that come from Tiks, looking up a decision or requirement by its
  ID or finding the next free ID, and checking the state of a pull request. Use
  for any of these, when asked to implement a plan or what to work on next, BEFORE writing any one-off script (node -e, python, a heredoc) to
  compute, check or rewrite something in this repository, and when a task needs
  a tool that does not exist yet: this skill says how to add one.
---

`tools/ai-tools` holds tools written for agents. Each one is a small
command-line program with a few commands. They replace scripts that were
otherwise written, run once and deleted, again and again.

Every tool and command is described in
[references/tools.md](references/tools.md). Read it to find the right tool.

## Use a tool

1. Look for a tool in [references/tools.md](references/tools.md) before you
   write a script. If one does almost what you need, extend it (see "Add or
   change a tool") rather than writing a script next to it.
2. Run it from the repository root. Most need no `npm ci`:

   ```sh
   node tools/ai-tools/src/bin/<tool>.mjs <command> [arguments] [options]
   ```

   `--help` after a tool lists its commands. After a command it explains its
   arguments and options.

3. Read the result:
   - Output is plain text for reading. `--json` prints JSON instead, for when
     the result feeds another step.
   - Exit code 0 means success, 1 means a check failed or an error occurred (the
     message says which), and 2 means the command line was wrong.

## Add or change a tool

Add a tool when you are about to write a script that you, or a later session,
would write again: anything general enough to have arguments. A one-off step,
such as a single edit, is still done with the normal editing tools.

The tools are plain JavaScript (ES modules, `.mjs`), with no build step:

```text
tools/ai-tools/
  vitest.config.mjs
  src/
    bin/<tool>.mjs        entry point: commands, options, output only
    lib/<tool>.mjs        the logic, as pure functions where possible
    lib/<tool>.spec.mjs   Vitest specs of the logic
    lib/cli.mjs           main, print, table, UsageError
    lib/git.mjs           git, without a shell
```

1. **Put logic in `src/lib/`, the command line in `src/bin/`.** An entry point
   calls `main({ name, summary, commands })` from `cli.mjs`. Each command has
   `usage`, `summary`, optional `help`, `options` (a `node:util` `parseArgs`
   options object) and `run(values, positionals)`, which prints its output and
   may return an exit code. Throw `UsageError` for a wrong command line. Offer
   `--json` on every command whose output could feed another step. Extend an
   existing tool with a new command when the job belongs to it.
2. **Work on Windows and Linux.** Start programs with `execFileSync` and a list of
   arguments, never through a shell. Accept `\r\n` in files.
3. **Guard every path.** Refuse a path from an argument or a file if it, or a
   symbolic link on the way, leads outside the repository. Write output to `tmp/`,
   which git ignores.
4. **Change no files without `--write`.** A tool that edits files prints the
   changes first and writes only with `--write`.
5. **Read the real sources, don't copy them.** Parse the docs or import the code,
   so the tool can't fall behind. Parsers throw on input they don't understand
   rather than skipping it, so a change of format fails loudly.
6. **Test it.** Write specs for the logic next to it, with fixtures in a
   `mkdtempSync()` folder that is removed afterwards. Test failures too, not
   only the result you hope for.
7. **Dependencies.** Use Node's standard library, so that a tool runs before
   `npm ci`. If a tool can't do without a package or another program, say so in
   its reference.
8. **Verify.** Run `npm run test:tools`, `npm run lint` and
   `npm run format:check`.
9. **Document it.** Update the tool's section in
   [references/tools.md](references/tools.md) in the same commit, and the
   description at the top of this file when a tool covers a new kind of job.

## Maintain the tools

- When a tool's result looks wrong, fix the tool rather than working around it
  with a script, and add a spec for the case.
- When a source changes format, the parser fails with a message naming the file
  and usually the line. Update the parser and its specs.
- Remove a tool or command that is no longer needed, together with its specs and
  its section in the reference.
