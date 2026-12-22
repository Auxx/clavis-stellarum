# Plan #4: Mission state and fixed-tick loop

| Step | Depends on | Implementer | Covers                                       |
| ---- | ---------- | ----------- | -------------------------------------------- |
| 1    | -          | Main        | AC-APP-004.2, A-1.10, A-1.13, A-1.14, A-1.32 |

The mission is plain data that advances one fixed tick at a time. A clock turns
real time into ticks and tells the renderer how far it is between two ticks.

## Out of scope

- Commands from the interface (#17). `tick` takes no input yet.
- Pausing from the interface (#39). The clock supports it already.

## Files

- `src/game/mission.ts` - `MissionState`, `createMission`, `tick`
- `src/game/clock.ts` - `TICK_RATE`, `secondsToTicks`, `Clock`
- `src/game/mission.spec.ts`, `src/game/clock.spec.ts`
- `src/game/testing/run-ticks.ts` - a helper for tests that run many ticks
- `eslint.config.js`

## Tasks

- [ ] **1. Clock.** Test that, at 20 ticks a second, 50 ms gives one tick, 125
      ms gives two ticks with 0.5 left over as `alpha`, a 2-second gap runs at
      most a set number of ticks and reports the time it dropped, and a paused
      clock runs no ticks. Implement `Clock.advance(nowMs)`, which returns the
      number of ticks to run and `alpha`. The caller passes the time in, so the
      clock never reads it.
- [ ] **2. Behind real time.** Dropped time counts as being behind: the clock is
      behind from the first `advance` that drops time until one that drops none.
      Test that it reports how long it has been behind, that this passes a
      second when every frame is too slow for more than a second, and that it
      returns to 0 after a single long gap. This way the debug overlay (#9) and
      the stress test (#22) can check AC-APP-004.2. Implement it.
- [ ] **3. Mission state.** Test that `createMission({ map, seed })` gives a state
      at tick 0 whose random generator comes from the seed, and that
      `structuredClone` of it is deeply equal to it. Implement `MissionState`
      with the tick count, the random state and the map.
- [ ] **4. Tick.** Test that `tick` advances the tick count, and that two
      missions with the same seed are deeply equal after 1,000 ticks. Implement
      `tick` as a fixed list of systems run in order, empty for now, and the
      `runTicks` helper.
- [ ] **5. No clock or chance in game logic.** Add ESLint rules for
      `src/game/` that forbid `Math.random`, `Date` and `performance` (A-1.32).
      Check that `npm run lint` fails on a test file that uses them, then
      remove it.

## Notes

- Start with at most 5 ticks per frame. If the loop falls further behind, drop
  the extra time instead of trying to catch up, and count it as being behind.
- Write the tick rate and the catch-up limit into
  [overview.md](../architecture/overview.md) under A-1.10 once chosen.
