# Plans

> Status: **Draft**

These plans build the [first playable version](../requirements/README.md)
(D-11.1) in small steps. Each plan can be implemented and reviewed on its own
in one sitting. The requirements are the source of truth for behaviour; a plan
only says how and in what order to build it. If a plan and a requirement
disagree, the requirement wins and the plan is fixed.

Plans are numbered **#1**, **#2** and so on. Numbers are never reused. A plan
that turns out to be unnecessary is marked **Skipped** with a reason, not
deleted.

## Index

Status is **Done**, **Skipped** or `-`. Update it in the same commit as the
work.

The index doesn't say which plans are in progress, because it only changes when
work is merged. A plan is in progress while a branch named `plan-NN` exists on
GitHub and the plan isn't **Done** here. To see what is in progress, what can
start now and what is waiting, run:

```sh
node tools/ai-tools/src/bin/plans.mjs list
```

| ID  | Plan                                                               | Step | Depends on                  | Implementer | Status  |
| --- | ------------------------------------------------------------------ | ---- | --------------------------- | ----------- | ------- |
| #1  | [Game values](01-game-values.md)                                   | 1    | -                           | Haiku       | Done    |
| #2  | [Map format and loader](02-map-format.md)                          | 1    | -                           | Sonnet      | Done    |
| #3  | [The test map](03-test-map.md)                                     | 1    | #2                          | Sonnet      | Done    |
| #4  | [Mission state and fixed-tick loop](04-mission-loop.md)            | 1    | -                           | Main        | Done    |
| #5  | [Start screen and mission screen](05-screens.md)                   | 1    | -                           | Sonnet      | Done    |
| #6  | [Camera model](06-camera-model.md)                                 | 1    | -                           | Sonnet      | Done    |
| #7  | [Renderer and terrain](07-renderer-terrain.md)                     | 1    | #3 #4 #5 #6                 | Main        | Done    |
| #8  | [Camera controls](08-camera-controls.md)                           | 1    | #6 #7                       | Main        | Done    |
| #9  | [Debug overlay](09-debug-overlay.md)                               | 1    | #7                          | Sonnet      | Done    |
| #10 | [Units in the mission state](10-units.md)                          | 2    | #1 #4 #9                    | Sonnet      | Done    |
| #11 | [Unit sprites](11-unit-sprites.md)                                 | 2    | #7 #10                      | Sonnet      | Done    |
| #12 | [Spatial grid](12-spatial-grid.md)                                 | 2    | -                           | Haiku       | Done    |
| #13 | [Pathfinding](13-pathfinding.md)                                   | 2    | #3                          | Split       | Done    |
| #14 | [Moving units](14-movement.md)                                     | 2    | #10 #12 #13                 | Main        | Done    |
| #15 | [Selection rules](15-selection-rules.md)                           | 2    | #6 #10                      | Sonnet      | Done    |
| #16 | [Pointer gestures](16-pointer-gestures.md)                         | 2    | #8                          | Main        | Done    |
| #17 | [Commands and move orders](17-commands-orders.md)                  | 2    | #14 #15 #16                 | Main        | Done    |
| #18 | [Mission HUD](18-mission-hud.md)                                   | 2    | #5 #11 #17                  | Sonnet      | Done    |
| #19 | [Weapons and damage](19-weapons-damage.md)                         | 3    | #1 #10                      | Split       | Done    |
| #20 | [Attacking](20-attacking.md)                                       | 3    | #14 #17 #19                 | Sonnet      | Done    |
| #21 | [Destruction, effects and alerts](21-destruction-alerts.md)        | 3    | #18 #20                     | Sonnet      | Done    |
| #22 | [Stress scenario and performance budget](22-stress-performance.md) | 3    | #9 #20                      | Main        | Done    |
| #23 | [Flow fields](23-flow-fields.md) (only if needed)                  | 3    | #14 #22                     | Main        | Skipped |
| #24 | [Resources and fuel balance](24-resources-fuel.md)                 | 4    | #1 #4                       | Haiku       | Done    |
| #25 | [Buildings in the mission state](25-buildings.md)                  | 4    | #10 #13 #15 #19             | Sonnet      | Done    |
| #26 | [Building sprites](26-building-sprites.md)                         | 4    | #7 #11 #24 #25              | Sonnet      | Done    |
| #27 | [Deploying the mobile camp](27-deploy-camp.md)                     | 4    | #18 #25 #26                 | Sonnet      | Done    |
| #28 | [Construction rules](28-construction-rules.md)                     | 4    | #24 #27                     | Sonnet      | Done    |
| #29 | [Construction menu and placement](29-construction-ui.md)           | 4    | #16 #28                     | Sonnet      | Done    |
| #30 | [Production queues](30-production-queues.md)                       | 4    | #24 #25                     | Sonnet      | Done    |
| #31 | [Production panel and gathering points](31-production-ui.md)       | 4    | #29 #30                     | Sonnet      | Done    |
| #32 | [Water pumps and the resource bar](32-water-resource-bar.md)       | 4    | #18 #28                     | Sonnet      | Done    |
| #33 | [Harvesting](33-harvesting.md)                                     | 4    | #14 #21 #28                 | Main        | Done    |
| #34 | [Gun turrets and attacking buildings](34-turrets-buildings.md)     | 4    | #21 #24 #25                 | Sonnet      | Done    |
| #35 | [Flares](35-flares.md)                                             | 5    | #7 #18 #24                  | Sonnet      | Done    |
| #36 | [Vision and fog](36-vision-fog.md)                                 | 5    | #11 #20 #22 #25 #28 #33     | Main        | -       |
| #37 | [Red's camp and guards](37-red-camp-guards.md)                     | 6    | #26 #34                     | Sonnet      | Done    |
| #38 | [Raids](38-raids.md)                                               | 6    | #30 #37                     | Sonnet      | -       |
| #39 | [Pausing](39-pausing.md)                                           | 6    | #17 #18                     | Sonnet      | -       |
| #40 | [Mission goal, winning and losing](40-win-lose.md)                 | 6    | #31 #32 #35 #36 #38 #39 #41 | Sonnet      | -       |
| #41 | [Build menu on the camp centre](41-camp-build-menu.md)             | 4    | #9 #29 #31                  | Sonnet      | -       |

The **Step** column matches the build order in the
[requirements](../requirements/README.md#suggested-build-order). Try each step
on the reference desktop and phone (NF-4.2) before starting the next one.

## Dependencies

A plan can start once every plan it depends on is **Done**. Plans with no
dependency between them can be built in any order, or at the same time.

```mermaid
graph LR
  subgraph S1[Step 1: map, camera, frame counter]
    P1[#1 Values]
    P2[#2 Map format]
    P3[#3 Test map]
    P4[#4 Mission loop]
    P5[#5 Screens]
    P6[#6 Camera model]
    P7[#7 Renderer]
    P8[#8 Camera controls]
    P9[#9 Debug overlay]
  end
  subgraph S2[Step 2: select and move]
    P10[#10 Units]
    P11[#11 Unit sprites]
    P12[#12 Spatial grid]
    P13[#13 Pathfinding]
    P14[#14 Movement]
    P15[#15 Selection rules]
    P16[#16 Gestures]
    P17[#17 Commands]
    P18[#18 HUD]
  end
  subgraph S3[Step 3: combat]
    P19[#19 Damage]
    P20[#20 Attacking]
    P21[#21 Destruction]
    P22[#22 Stress test]
    P23[#23 Flow fields]
  end
  subgraph S4[Step 4: camps, resources, production]
    P24[#24 Resources]
    P25[#25 Buildings]
    P26[#26 Building sprites]
    P27[#27 Deploy]
    P28[#28 Construction]
    P29[#29 Construction UI]
    P30[#30 Production]
    P31[#31 Production UI]
    P32[#32 Water, resource bar]
    P33[#33 Harvesting]
    P34[#34 Turrets]
    P41[#41 Build menu on camp]
  end
  subgraph S5[Step 5: flares and vision]
    P35[#35 Flares]
    P36[#36 Vision]
  end
  subgraph S6[Step 6: enemy, win, lose]
    P37[#37 Red camp]
    P38[#38 Raids]
    P39[#39 Pausing]
    P40[#40 Win and lose]
  end
  P2 --> P3
  P3 & P4 & P5 & P6 --> P7
  P6 & P7 --> P8
  P7 --> P9
  P1 & P4 & P9 --> P10
  P7 & P10 --> P11
  P3 --> P13
  P10 & P12 & P13 --> P14
  P6 & P10 --> P15
  P8 --> P16
  P14 & P15 & P16 --> P17
  P5 & P11 & P17 --> P18
  P1 & P10 --> P19
  P14 & P17 & P19 --> P20
  P18 & P20 --> P21
  P9 & P20 --> P22
  P14 & P22 --> P23
  P1 & P4 --> P24
  P10 & P13 & P15 & P19 --> P25
  P7 & P11 & P24 & P25 --> P26
  P18 & P25 & P26 --> P27
  P24 & P27 --> P28
  P16 & P28 --> P29
  P24 & P25 --> P30
  P29 & P30 --> P31
  P18 & P28 --> P32
  P14 & P21 & P28 --> P33
  P21 & P24 & P25 --> P34
  P7 & P18 & P24 --> P35
  P11 & P20 & P22 & P25 & P28 & P33 --> P36
  P26 & P34 --> P37
  P30 & P37 --> P38
  P17 & P18 --> P39
  P9 & P29 & P31 --> P41
  P31 & P32 & P35 & P36 & P38 & P39 & P41 --> P40
```

## Who implements a plan

Each plan names its implementer. The choice weighs how much judgement the work
needs against the cost of a subagent, which starts without this conversation
and has to read its way in.

| Implementer | When                                                                                                                                                                             | Plans                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| **Haiku**   | Small, fully specified and mechanical: the tests can be written straight from the plan, and there are no design choices left.                                                    | #1 #12 #24                           |
| **Sonnet**  | Well specified, with clear tests, but more code or some UI work. Mistakes are cheap to spot in review.                                                                           | Most plans                           |
| **Split**   | The rules are subtle but the code is standard. The main session writes the failing tests, so the specification is right, and a Sonnet subagent writes the code that passes them. | #13 #19                              |
| **Main**    | Shapes the architecture, ties many parts together, or depends on feel and performance: the loop, the renderer, input, movement, harvesting and vision. Done in the main session. | #4 #7 #8 #14 #16 #17 #22 #23 #33 #36 |

Run subagents one at a time, in the main working tree, unless two plans touch
different folders. A subagent gets this prompt, with the plan filled in:

> Implement plan #N in `docs/plans/NN-name.md` for the project in this
> repository. Read `CLAUDE.md` and the plan first, then the requirements and
> decisions the plan cites. Work through the tasks in order, using TDD: for
> each task, write the tests first, run them and see them fail for the right
> reason, then write the code that makes them pass. Don't change files the plan
> doesn't mention without a reason, and don't build anything the plan leaves
> out. When done, `npm run lint`, `npm test` and `npm run format:check` must
> pass. Tick the finished tasks in the plan. Don't commit. Report what you
> built, any decision you had to make, and anything left undone.

## How a plan is done

1. Claim the plan before any other work, with
   `node tools/ai-tools/src/bin/plans.mjs claim NN`. Leave out the number to get
   the ready plan that unblocks the most others. This creates the branch
   `plan-NN` from the latest `master`, pushes it and switches to it. If the plan
   is already claimed, don't work on it unless the user asks you to continue it.
2. Do all the work on that branch and open the pull request from it, in cloud
   sessions too. A cloud session may push to it although its own branch has
   another name.
3. Work through the tasks with TDD. Each task starts with tests that fail, then
   the code that makes them pass. Run `npm run e2e` too when the plan touches
   the screen.
4. Run `npm run lint`, `npm test` and `npm run format:check`.
5. Commit everything to the branch, so the review sees new files too. Then start
   the review (below).
6. Fix what the review finds, or note why a finding is not fixed.
7. Update the documentation the plan changed: a new value in
   [values.md](../requirements/values.md), a _(My call.)_ in
   [decisions.md](../architecture/decisions.md), an answered question.
8. Set the plan to **Done**, commit the fixes and documentation, and open a pull
   request.
9. Once the pull request is merged, delete the branch. To drop a plan instead, run
   `node tools/ai-tools/src/bin/plans.mjs release NN`. Cloud sessions can't delete
   branches, so there the user does it on GitHub.
10. When a step's last plan is done, try the step on the reference phone and
    desktop and write down anything that feels wrong as a new plan or an open
    question.

## Review

Every plan, whoever implemented it, is reviewed by a dedicated subagent on Opus
5.6 (`claude-opus-5-6`) before it is marked **Done**. The Agent tool only takes
the alias `opus`, so the reviewer says which model it runs on. If that isn't
Opus 5.6, set the full model ID in an agent definition in `.claude/agents/` and
review again. The reviewer gets this prompt, with the plan filled in:

> Review the implementation of plan #N in `docs/plans/NN-name.md`. Read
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
