# Plan #39: Pausing

| Step | Depends on | Implementer | Covers      |
| ---- | ---------- | ----------- | ----------- |
| 6    | #17 #18    | Sonnet      | REQ-MIS-004 |

The player can pause, look around and give orders while paused, and the
mission pauses by itself when the page is hidden.

## Files

- `src/app/hud/pause-menu.ts` (with template and styles)
- `src/app/screens/mission-screen.ts`
- tests next to each file, and `e2e/pause.spec.ts`

## Tasks

- [x] **1. Pausing.** Component test: a pause button and the space bar pause and
      continue (AC-MIS-004.1). Implement it with the clock's pause from #4. The
      frame loop keeps drawing.
- [x] **2. Orders while paused.** Test that while paused the camera moves, units
      can be selected and orders are marked, and that the commands are applied
      on the first tick after continuing (AC-MIS-004.2).
- [x] **3. Hidden page.** Test that the mission pauses when the page is hidden
      and stays paused when it is shown again (AC-MIS-004.3). Implement it with
      `visibilitychange`.
- [x] **4. Pause menu.** Component test: the pause menu offers continue, restart
      and leave; restart and leave ask for confirmation (AC-MIS-004.4).
      Restart creates the same scenario again, and leave returns to the start
      screen.
- [x] **5. e2e.** Pause, order a unit to move, check it hasn't moved, continue,
      and check it moves.
