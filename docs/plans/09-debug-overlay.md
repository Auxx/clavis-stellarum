# Plan #9: Debug overlay

| Step | Depends on | Implementer | Covers               |
| ---- | ---------- | ----------- | -------------------- |
| 1    | #7         | Sonnet      | AC-APP-004.3, A-1.11 |

A hidden overlay shows the frame rate, the time spent on game logic and the
number of units. It is turned on with `?debug` in the address, which also works
on a phone. _(My call.)_

## Out of scope

- The stress scenario (#22). The unit count reads 0 until units exist (#10).

## Files

- `src/app/render/frame-stats.ts`
- `src/app/hud/debug-overlay.ts`
- tests next to each file

## Tasks

- [ ] **1. Statistics.** Test that `FrameStats` gives the average frames per
      second and the average and worst tick time over the last second, and how
      long the clock has been behind real time (#4). Implement it with a fixed
      ring buffer, so it allocates nothing per frame.
- [ ] **2. Overlay.** Component test: the overlay is absent without `?debug`, and
      with it shows frames per second, tick time, time behind and unit count.
      Implement it, updating four times a second rather than every frame
      (A-1.11).
- [ ] **3. Timing.** Record tick and frame times in the frame loop with
      `performance.now()`. This is outside `src/game/`, so A-1.32 allows it.
