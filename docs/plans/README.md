# Plans

> Status: **Draft**

Work is split into small plans. Each one can be implemented and reviewed on its
own in one sitting. The [requirements](../requirements/README.md) are the source
of truth for behaviour; a plan only says how and in what order to build it. If a
plan and a requirement disagree, the requirement wins and the plan is fixed.

This page holds the rules for all plans. The plans themselves are listed in one
index per version or milestone:

| Milestone | Index                                                  | About                                                        |
| --------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| 0.4.0     | [2026-12-25-0.4.0-index.md](2026-12-25-0.4.0-index.md) | Missions 4 and 5, research, build mode and the mini games    |
| 0.5.0     | [2026-12-26-0.5.0-index.md](2026-12-26-0.5.0-index.md) | Sound, settings, the radar, offline play and saves in files  |
| 0.6.0     | [2026-12-27-0.6.0-index.md](2026-12-27-0.6.0-index.md) | Shinsei Biotech, mission 6, mech, artillery and overcharging |
| 0.7.0     | [2026-12-29-0.7.0-index.md](2026-12-29-0.7.0-index.md) | Missions 7 and 8, the shield carrier and rebuilding          |

The plans of 0.1.0, 0.2.0 and 0.3.0 are all finished and were deleted on 2026-12-25. What still
matters from them is in the requirements, the decisions and the open questions. To read one, use
`git ls-tree --name-only 02c4a3e docs/plans/` and `git show 02c4a3e:docs/plans/<file>`. Commits and
branches from before 0.2.0 call the plans of 0.1.0 by their number alone, such as #28 or `plan-28`.

## Names

| File  | Name                                | Example                                    |
| ----- | ----------------------------------- | ------------------------------------------ |
| Index | `<date>-<milestone>-index.md`       | `2026-12-25-0.4.0-index.md`                |
| Plan  | `<date>-<milestone>-<ID>-<name>.md` | `2026-12-25-0.4.0-01-translation-setup.md` |

- The date is the day the file was created, and never changes. A plan added to a
  milestone later has a later date than its index.
- The milestone is the version, or the name of the milestone on GitHub.
- IDs have two digits and start at 01 in each milestone. They are never reused. A
  plan that turns out to be unnecessary is marked **Skipped** with a reason, not
  deleted.
- Outside its milestone's files, a plan is called by its milestone and ID, such
  as **0.4.0-01**. Its branch is `plan-0.4.0-01`. Inside them, **#1** is enough.
  Don't write #1 in a commit or pull request, where GitHub takes it for an issue.

## The top of a plan

Each plan starts with its title and a table with one row, which the `plans` tool reads:

```md
# Plan 0.5.0-04: Volumes in the settings

| Status | Step | Depends on | Implementer | Covers      | Issue |
| ------ | ---- | ---------- | ----------- | ----------- | ----- |
| -      | 2    | #2 #3      | Sonnet      | REQ-SET-002 | -     |
```

- **Status** is `-`, **Done** or **Skipped**. Change it in the same pull request as the
  work. It is written here and nowhere else.
- **Step** is a number. The index says what each step is.
- **Depends on** lists plans of the same milestone. A plan can start once all of them
  are **Done** or **Skipped**.
- To add a plan, add its file with the next free ID. If two pull requests take the
  same ID, the checks of the second one fail once it has the latest `master`, and its
  plan gets another ID.

## Indexes

An index is an overview for people. Its table and its graph are made from the plans:
after every change of a plan on `master`, a GitHub Action makes them again and pushes
them to `master` (D-11.8). **Never change them in a pull request**, or plans that are
finished at the same time conflict again. The text around them is written by hand: what
the milestone is about, what its steps are, and notes on several plans.

Neither a plan nor an index says that a plan is in progress, because they only change
when work is merged. A plan is in progress while its branch exists on GitHub and the
plan isn't **Done**. To see what is in progress, what can start now and what is
waiting, in all milestones, run:

```sh
node tools/ai-tools/src/bin/plans.mjs list
```

If an index is out of date, look at the last run of "Plan index" under Actions on GitHub, which
says what is wrong with which plan. "Run workflow" starts it again.

To start a milestone, add its index and list it above. Put these lines where the table
and the graph go. The action fills them:

```md
<!-- plans:table -->
<!-- /plans:table -->

<!-- plans:graph -->
<!-- /plans:graph -->
```

## Who implements a plan

Each plan names its implementer. The choice weighs how much judgement the work
needs against the cost of a subagent, which starts without this conversation
and has to read its way in.

| Implementer | When                                                                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Haiku**   | Small, fully specified and mechanical: the tests can be written straight from the plan, and there are no design choices left.                                                    |
| **Sonnet**  | Well specified, with clear tests, but more code or some UI work. Mistakes are cheap to spot in review.                                                                           |
| **Split**   | The rules are subtle but the code is standard. The main session writes the failing tests, so the specification is right, and a Sonnet subagent writes the code that passes them. |
| **Main**    | Shapes the architecture, ties many parts together, or depends on feel and performance: the loop, the renderer, input, movement, harvesting and vision. Done in the main session. |

Run subagents one at a time, in the main working tree, unless two plans touch
different folders. A subagent gets this prompt, with the plan filled in:

> Implement plan M-NN in `docs/plans/DATE-M-NN-name.md` for the project in this
> repository. Read `CLAUDE.md` and the plan first, then the requirements and
> decisions the plan cites. Work through the tasks in order, using TDD: for
> each task, write the tests first, run them and see them fail for the right
> reason, then write the code that makes them pass. Don't change files the plan
> doesn't mention without a reason, and don't build anything the plan leaves
> out. When done, `npm run lint`, `npm test` and `npm run format:check` must
> pass. Tick the finished tasks in the plan. Don't commit. Report what you
> built, any decision you had to make, and anything left undone.

## How a plan is done

`M-NN` stands for the plan's ID, such as `0.4.0-01`.

1. Claim the plan before any other work, with
   `node tools/ai-tools/src/bin/plans.mjs claim M-NN`. Leave out the plan to get
   the ready plan that unblocks the most others. This creates the branch
   `plan-M-NN` from the latest `master`, pushes it and switches to it. If the plan
   is already claimed, don't work on it unless the user asks you to continue it.
2. Do all the work on that branch and open the pull request from it, in cloud
   sessions too. A cloud session may push to it although its own branch has
   another name.
3. Work through the tasks with TDD. Each task starts with tests that fail, then
   the code that makes them pass. Run `npm run e2e` too when the plan touches
   the screen. Play a mission to its end only in the game tests, never in an
   end-to-end test (D-11.5).
4. Run `node tools/ai-tools/src/bin/check.mjs run`, which is `npm run lint`, `npm test` and
   `npm run format:check` with short output.
5. Commit everything to the branch, so the review sees new files too. Then start
   the review (below).
6. Fix what the review finds, or note why a finding is not fixed.
7. Update the documentation the plan changed: a new value in
   [values.md](../requirements/values.md), a _(My call.)_ in
   [decisions.md](../architecture/decisions.md), an answered question.
8. Set the plan to **Done** in its own file, not in the index, commit the fixes and documentation, and
   open a pull request. If the plan has GitHub issues, write `Fixes #46` in it for
   each one, so that merging closes them.
9. Once the pull request is merged, delete the branch. To drop a plan instead, run
   `node tools/ai-tools/src/bin/plans.mjs release M-NN`. Cloud sessions can't delete
   branches, so there the user does it on GitHub.
10. When the last plan of a milestone, or of a step in it, is done, try it on the
    reference phone and desktop and write down anything that feels wrong as a new
    plan or an open question.

## Review

Every plan, whoever implemented it, is reviewed by a dedicated subagent on Opus
5.6 (`claude-opus-5-6`) before it is marked **Done**. The Agent tool only takes
the alias `opus`, so the reviewer says which model it runs on. If that isn't
Opus 5.6, set the full model ID in an agent definition in `.claude/agents/` and
review again. The reviewer gets this prompt, with the plan filled in:

> Review the implementation of plan M-NN in `docs/plans/DATE-M-NN-name.md`. Read
> `CLAUDE.md`, the plan, and the requirements and decisions it cites, then the
> changes with `git diff origin/master...HEAD`. Run `git status` too, and read
> any uncommitted or untracked files. Check that:
>
> - every task in the plan is done, and nothing outside the plan was built;
> - every acceptance criterion the plan covers has a test that would fail if the
>   behaviour broke, and the tests check behaviour rather than implementation;
> - the code is correct, including edge cases and the tick-by-tick order of
>   events;
> - `src/game/` stays free of Angular, the DOM, `Math.random` and the clock
>   (A-1.3, A-1.32), and the mission state stays plain data (A-1.13);
> - game logic doesn't do work per tick that grows faster than the number of
>   units needs, and the renderer doesn't allocate per frame without need;
> - numbers come from `values.ts`, not from the code, and names follow the
>   glossary;
> - the documentation the plan changed is updated.
>
> Start the report with the exact ID of the model you run on. Then list findings
> ranked by severity, each with the file, line, what is wrong and how it fails.
> Don't change any files.
