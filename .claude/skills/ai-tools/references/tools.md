# AI tools reference

Every tool in `tools/ai-tools/src/bin/`, run from the repository root as
`node tools/ai-tools/src/bin/<tool>.mjs <command>`. `--help` gives the full
options of each command. This file says what each tool is for, how it works and
what to watch out for. The rules shared by all tools are in
[SKILL.md](../SKILL.md).

| Tool              | For                                                                   |
| ----------------- | --------------------------------------------------------------------- |
| [`plans`](#plans) | Which implementation plans are in progress or ready, and claiming one |

## `plans`

Tells agents that work at the same time apart (D-11.2). A plan is in progress
while its branch, such as `plan-0.2.0-01`, exists on GitHub.

| Command                    | Does                                                             |
| -------------------------- | ---------------------------------------------------------------- |
| `list [--json]`            | Lists the plans in progress, ready (best first) and waiting      |
| `claim [<plan>] [--json]`  | Claims a plan, or the best ready one, and switches to its branch |
| `release <plan> [--force]` | Drops a claim by deleting its branch on GitHub                   |

- **Everything comes from GitHub.** Each command fetches first, and reads every
  `docs/plans/<date>-<milestone>-index.md` from `origin/master`, not from your
  files. Offline, it fails.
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
