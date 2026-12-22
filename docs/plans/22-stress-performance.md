# Plan #22: Stress scenario and performance budget

| Step | Depends on | Implementer | Covers                                         |
| ---- | ---------- | ----------- | ---------------------------------------------- |
| 3    | #9 #20     | Main        | AC-APP-004.1, 004.2, 004.4, AC-APP-002.2, NF-4 |

A scenario with the full load in AC-APP-004.1 that can be started directly,
a benchmark that warns early when a tick gets slow, and the first real
measurements on the reference devices.

## Out of scope

- Fixing every slow spot. This plan measures, fixes what is cheap, and writes
  new plans for the rest.

## Files

- `src/game/scenarios/stress.ts`
- `src/game/mission.bench.ts`
- `e2e/performance.spec.ts` - not run by default
- `docs/architecture/non-functional.md`

## Tasks

- [x] **1. Stress scenario.** Test that `?scenario=stress` creates 80 units, and
      that after a few seconds of ticks about 40 are moving and 20 are
      fighting (AC-APP-004.1, 004.4). Implement it: two groups that keep moving
      back and forth, and two that fight and are topped up when they die.
- [x] **2. Benchmark.** Add a benchmark of one tick in the stress scenario. Set a
      budget, for example a tick under 5 ms in Node on the reference desktop, so
      game logic never falls behind (AC-APP-004.2). Write the budget into NF-4.
- [x] **3. Browser check.** An e2e test, run with `npm run e2e -- --grep
@perf`, that runs the stress scenario for 20 seconds and reads the frame
      rate, time behind and total time dropped from the debug overlay. Keep it out of CI, where
      timings are unreliable.
- [x] **4. Measure on devices.** With the user, run the stress scenario on the
      Pixel 10 Pro through Chrome remote debugging (A-1.30) and on the Windows
      11 desktop. Record frames per second, tick time and the time from the
      start button to the first frame (AC-APP-002.2) in NF-4.1. Also run it on
      the desktop with Chrome's 4× CPU slowdown, as a rough guide to cheaper
      phones.
- [x] **5. Act on the results.** Fix what is cheap. For the rest, add plans to
      the index, for example #23 flow fields, or a move to PixiJS (A-1.4).

## Notes

- The results are in NF-4.1. Nothing was slow enough to need a fix or a new plan, so #23
  is skipped. Still to be noted there: the time to start on the phone, and the desktop
  with a CPU 4 times slower.
- The review of #20 found that 80 units of one side ordered to attack one target don't
  settle: many keep moving, and some stay out of range. Groups of up to 60 do settle.

- The overlay's numbers have a `data-testid` each, such as `debug-fps`,
  `debug-behind` and `debug-dropped` (#9).
- The total time dropped also counts time the page was hidden, until #39 pauses
  the mission then. Keep the page visible, or compare the totals at the start and
  end of the measurement.
- Development scenarios are listed in `src/game/scenarios/dev-scenarios.ts`, and
  the production build leaves them out (#11). To measure a production build, add a
  build configuration without that file replacement.
