# Plan #23: Flow fields (only if needed)

| Step | Depends on | Implementer | Covers              |
| ---- | ---------- | ----------- | ------------------- |
| 3    | #14 #22    | Main        | A-1.9, AC-UNT-003.4 |

Large groups follow one shared flow field to their target instead of each
running A\*. **Only build this if** it is needed:

- If the narrow gap test in #14 can't pass with A\*, build this straight after
  #14, before #17.
- Otherwise, decide after the stress test in #22. If that shows pathfinding is
  fast enough, mark this plan **Skipped** in the index with the measurements.

## Files

- `src/game/path/flow-field.ts`
- `src/game/path/flow-field.spec.ts`, `src/game/path/flow-field.bench.ts`
- `src/game/units/order-move.ts`

## Tasks

- [ ] **1. Field.** Test that a flow field built from a target points every
      reachable tile one step closer to it along the shortest route, and that
      unreachable tiles have no direction. Implement it with Dijkstra's
      algorithm over the blocked grid, with the same step costs as A\* (#13),
      since diagonal steps are longer.
- [ ] **2. Cache.** Test that fields are reused for the same target tile while
      the blocked grid's version is unchanged, and dropped when it changes.
      Implement a small cache with a size limit.
- [ ] **3. Groups use it.** Test that a group of 8 or more units given one move
      order uses a flow field, and still arrives spread out with no overlap
      (AC-UNT-003.3). Run the narrow gap test again (AC-UNT-003.4), and remove
      its expected failure mark if #14 left one.
- [ ] **4. Measure.** Run the benchmarks from #13 and #14, and #22 if it is
      done, again and record the difference.

## Notes

- The narrow gap test in #14 passes with A\*, so this waited for #22.
- **Skipped** after #22. With 80 units, 40 of them moving in groups of 20, a tick takes
  0.15 ms on average and 1.8 ms at worst on the reference desktop, against a budget of
  5 ms (NF-4.3). Shared flow fields would save too little to be worth building.
