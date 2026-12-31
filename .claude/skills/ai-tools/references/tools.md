# AI tools reference

Every tool in `tools/ai-tools/src/bin/`, run from the repository root as
`node tools/ai-tools/src/bin/<tool>.mjs <command>`. `--help` gives the full
options of each command. This file says what each tool is for, how it works and
what to watch out for. The rules shared by all tools are in
[SKILL.md](../SKILL.md).

| Tool                | For                                                                     |
| ------------------- | ----------------------------------------------------------------------- |
| [`plans`](#plans)   | Which implementation plans are in progress or ready, and claiming one   |
| [`check`](#check)   | Lint, the formatting check and unit tests, with only the failures shown |
| [`docs`](#docs)     | What a decision or requirement says, and the next free ID               |
| [`pr`](#pr)         | The checks, conflicts and preview of a pull request                     |
| [`shots`](#shots)   | Screenshots and GIFs of the game on a phone and a desktop               |
| [`sounds`](#sounds) | Making the sounds of buttons and notifications with Tiks                |

## `plans`

Tells agents that work at the same time apart (D-11.2). A plan is in progress
while its branch, such as `plan-0.2.0-01`, exists on GitHub.

| Command                    | Does                                                             |
| -------------------------- | ---------------------------------------------------------------- |
| `list [--json]`            | Lists the plans in progress, ready (best first) and waiting      |
| `claim [<plan>] [--json]`  | Claims a plan, or the best ready one, and switches to its branch |
| `release <plan> [--force]` | Drops a claim by deleting its branch on GitHub                   |
| `index [--write]`          | Shows what is out of date in the indexes, or makes them again    |

- **Everything but `index` comes from GitHub.** The other commands fetch first, and read the
  table at the top of every plan in `docs/plans/` from `origin/master`, not from your
  files. Offline, they fail.
- **`index` is for the GitHub Action** "Plan index", which runs it on `master` after every
  change of a plan (D-11.8). It reads your files. Use it without `--write` to check a new plan. Don't
  commit what `--write` changes, because that is what makes pull requests conflict.
- **One wrong plan stops every command,** with a message that names the file. The tool's
  tests read all plans too, so the checks of a pull request find it before the merge.
- **`<plan>`** is the milestone and ID, such as `0.2.0-01`. The ID alone, such as
  `1`, means the plan that isn't finished. If several milestones have one, the
  command fails and names them.
- **Ready** means that every plan it depends on is **Done** or **Skipped** and
  nobody has claimed it. The plan that unblocks the most unfinished plans, also
  through other plans, comes first, and otherwise the one in the oldest index.
- **A claim** is a pushed branch with one empty commit on top of `master`. If two
  agents claim at once, GitHub accepts one. With no plan number, the other agent
  gets the next plan. With a number, its command fails.
- **Other branch names.** `plan-0.2.0-01-unit-animations` counts as a claim too. A
  branch such as `plan-01`, without the milestone, claims nothing, and `list` reports
  it. So always use `claim`.
- **An old claim** may be abandoned work. `list` shows the time of its last
  commit. Ask the user before you release or continue a claim that isn't yours.
- **`release` keeps unmerged work.** It refuses when the branch has commits that
  aren't on `master`, unless you pass `--force`. After a squash merge it also
  refuses, because `master` has other commits. A branch left behind by a finished
  plan does no harm.
- **Cloud sessions can't delete branches.** `release` fails there, so ask the user
  to delete the branch on GitHub.

## `check`

Runs what has to pass before a commit, and prints one line for each check that passed and what is wrong for
one that failed. Needs `npm ci` and the Node version in `.nvmrc`.

| Command                             | Does                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `run [<check>...] [--json]`         | Runs every check, or some of `lint`, `format`, `ui`, `build`, `tools`, `game` |
| `test <spec or folder>... [--json]` | Runs some unit tests, each with the runner it needs                           |

- **The checks are the scripts in `package.json`:** `run` covers `npm run lint`,
  `npm run format:check` and all of `npm test`. A spec of the tool fails when `npm test` gets a part that it doesn't
  know. `build` is `test:build`, the tests of the build tools, not a build.
- **The game tests run last, by themselves.** Two slow ones run out of time when lint and the other tests
  take the processor.
- **The full output** is in `tmp/check/<check>.log`. Each run overwrites it.
- **`test` takes paths** such as `src/app/sound` or `src/game/clock.spec.ts`, also from several parts at once.
- **It doesn't run end-to-end tests.** Use `npm run e2e -- <name>` for those. In a cloud session it uses the
  Chromium that is installed there.

## `docs`

Finds what `docs/` says under an ID, so that a long document needn't be read or searched.

| Command                             | Does                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `show <id>... [--json]`             | Prints an item, such as `D-47.2` or `AC-APP-005.9`, or a section, such as `D-47` or `REQ-APP-010` |
| `next <section or prefix> [--json]` | Prints the next free ID: after `D-52` such as `D-52.6`, after `D` such as `D-53`                  |
| `check [--json]`                    | Lists the IDs that are defined twice, and exits with 1 if there are any                           |

- **`next` counts every branch on GitHub** and your own files, because a plan that isn't merged may have
  taken a number. It fetches first, so it fails offline. It reserves nothing: until you push, another agent can
  get the same ID.
- **After merging `master`, run `check`.** Two plans can still have taken one ID. The tool's tests check it too.
- **An ID is defined** by a list item that starts with it in bold, or by a heading that starts with it.

## `pr`

Shows what there is to know about a pull request before a merge. Needs `gh`, signed in.

| Command                      | Does                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| `status [<number>] [--json]` | Shows the state, conflicts, Netlify preview and checks, and what a failed check reported |

- **Without a number** it takes the pull request of the current branch.
- **It exits with 1** when a check failed or there are conflicts. Checks that still run are listed, and don't
  count as failed. It looks once: to wait, look again later.
- **It tells you when your files are at another commit** than the pull request, as after a commit that isn't pushed.

## `shots`

Opens the game in Chromium and takes pictures of it. Needs `npm ci`, the Node version in `.nvmrc`, and `ffmpeg` for a GIF.

| Command                              | Does                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `take <play test or path> [options]` | Opens it on a phone, a phone on its side and a desktop, and takes a picture of each |

```sh
node tools/ai-tools/src/bin/shots.mjs take collateral --step click:pause-toggle
node tools/ai-tools/src/bin/shots.mjs take stress --size phone --gif 5
```

- **Play tests** are the names in the list behind `?test`. A wrong name prints them all. When a mission asks for
  its building and research first, the tool starts it with what is chosen there. `--choose clinic` presses a card
  in that dialog before, and can be repeated.
- **`--step`** does something before the picture: `click:<test ID>`, `key:<key>`, `at:<x>,<y>`, `wait:<ms>`
  or `skip:<ms>`, which lets the game run that long but takes only a part of the time. Steps run in order. Use them to go on from a path too, such as `take / --step click:new-campaign`.
- **`--gif <seconds>`** moves the game's clock itself, so the film runs evenly however slow the machine is.
- **The files** are in `tmp/shots/`, or another folder in `tmp/` with `--out`: one for each size, such as `collateral-phone.png`,
  and `collateral-all.png` with all sizes side by side. A second run overwrites them.
- **Keep `npm start` running** when you take several. Without it, the tool starts a server and stops it each time.
- **It is Chromium only.** What Safari or Firefox shows can differ.

## `sounds`

Makes the sounds in `src/sounds/` that come from the Tiks library (D-52.6). Needs `npm ci`, the Node version in `.nvmrc`, and `ffmpeg`.

| Command                   | Does                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `tiks [--write] [--json]` | Prints how loud and long each file is, and with `--write` replaces those in `src/sounds/` |

- **To change a sound,** change `THEME` or `TIKS_SOUNDS` in `tools/ai-tools/src/lib/sounds.mjs`, and run it with `--write`.
- **The loudness** is that of the loudest 50 ms. The tool fails if a file comes out more than 1 dB away from what is asked,
  and then replaces nothing.
- **It repeats itself:** the noise is the same each time, so with the same ffmpeg a file changes only when its sound does.
