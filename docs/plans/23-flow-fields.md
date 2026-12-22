# Plan #23: Flow fields (only if needed)

| Step | Depends on | Implementer | Covers              |
| ---- | ---------- | ----------- | ------------------- |
| 3    | #22        | Main        | A-1.9, AC-UNT-003.4 |

Large groups follow one shared flow field to their target instead of each
running A\*. **Only build this if** the narrow gap test in #14 needed a
workaround, or the stress test in #22 shows pathfinding is too slow. Otherwise,
mark it **Skipped** in the index with the measurements that showed it isn't
needed.

## Files

- `src/game/path/flow-field.ts`
- `src/game/path/flow-field.spec.ts`, `src/game/path/flow-field.bench.ts`
- `src/game/units/order-move.ts`

## Tasks

- [ ] **1. Field.** Test that a flow field built from a target points every
      reachable tile one step closer to it along the shortest route, and that
      unreachable tiles have no direction. Implement it with a breadth-first
      search over the blocked grid.
- [ ] **2. Cache.** Test that fields are reused for the same target tile while
      the blocked grid's version is unchanged, and dropped when it changes.
      Implement a small cache with a size limit.
- [ ] **3. Groups use it.** Test that a group of 8 or more units given one move
      order uses a flow field, and still arrives spread out with no overlap
      (AC-UNT-003.3). Run the narrow gap test again (AC-UNT-003.4).
- [ ] **4. Measure.** Run the benchmarks from #13, #14 and #22 again and record the
      difference.
