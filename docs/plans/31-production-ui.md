# Plan #31: Production panel and gathering points

| Step | Depends on | Implementer | Covers                     |
| ---- | ---------- | ----------- | -------------------------- |
| 4    | #29 #30    | Sonnet      | AC-BLD-003.1, 003.4, 003.5 |

Selecting a barracks or vehicle factory shows what it can make, its queue, and a
way to set its gathering point.

## Files

- `src/app/hud/production-panel.ts` (with template and styles)
- `src/app/input/rally-mode.ts`
- `src/app/render/rally-marks.ts`
- tests next to each file, and `e2e/production.spec.ts`

## Tasks

- [ ] **1. Panel.** Component test: selecting a production building shows the
      units it can make, each with its cost and what is missing (AC-BLD-003.1,
      AC-ECO-001.3), using the cost label from #29. Pressing one sends
      `enqueue`. Implement it.
- [ ] **2. Queue.** Component test: the panel shows the queue, with progress on
      the first unit (AC-BLD-003.4), and pressing a queued unit sends
      `dequeue`.
- [ ] **3. Gathering point.** Test that the gathering point button, then a tap or
      click on the map, sends `setRally`. On desktop, a right click on the map
      with only a production building selected does the same. Implement it,
      and draw the gathering point while the building is selected.
- [ ] **4. e2e.** On the phone: build a barracks in the buildings scenario,
      queue a squad, and see it walk to a gathering point set by hand.
