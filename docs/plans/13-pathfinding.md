# Plan #13: Pathfinding

| Step | Depends on | Implementer | Covers                            |
| ---- | ---------- | ----------- | --------------------------------- |
| 2    | #3         | Split       | AC-UNT-003.1, AC-UNT-003.2, A-1.9 |

A\* on the tile grid finds a path around rocks and, later, buildings. When the
target can't be reached it finds the reachable tile nearest to it.

**Split:** the main session writes the failing tests in tasks 1 to 4 and
commits them to the branch. A Sonnet subagent then writes the code.

## Out of scope

- Following a path, and units avoiding each other (#14).
- Flow fields (#23).

## Files

- `src/game/path/blocked-grid.ts` - which tiles block movement, with a version
- `src/game/path/find-path.ts`
- `src/game/path/binary-heap.ts`
- tests next to each file, and `src/game/path/find-path.bench.ts`

## Tasks

- [x] **1. Blocked grid.** Test that a grid made from the map blocks rock tiles,
      that blocking or freeing a rectangle of tiles changes them and raises the
      version, and that the version doesn't change when nothing does. The
      version tells moving units to look again for a path (AC-UNT-003.5).
- [x] **2. Finding a path.** Test: a straight path on open ground, a path round a
      wall, no diagonal step between two blocked tiles, and an empty path when
      start and target are the same tile.
- [x] **3. Unreachable targets.** Test that a target on rock, or on an island cut
      off by rock, gives a path to the reachable tile nearest to the target,
      with ties broken by the shorter path (AC-UNT-003.2).
- [x] **4. Same answer every time.** Test that the same query always gives the
      same path, so missions stay deterministic.
- [x] **5.** Implement the binary heap, the blocked grid and `findPath`, with
      8-way moves and the octile distance as heuristic, reusing its arrays
      between searches.
- [x] **6. Straighter paths.** Test that a path across open ground is reduced to
      its turning points by checking line of sight between them. Implement it.
- [x] **7. Benchmark.** Add a benchmark of the slowest path across the test map.
      It should take under 2 ms in Node on the reference desktop.

## Notes

- A diagonal step needs both tiles beside it free, not just one of them, and a
  straightened leg follows the same rule. Otherwise a unit's centre would touch
  the corner of a rock. _(My call.)_ It never makes a tile unreachable.
- `npm run bench` shows more than the real time, because Vitest adds overhead to
  every call between modules. In a cloud container the slowest path took 3.6 ms
  there and 1.3 ms in a bundled build, which is what the game runs. The 2 ms
  target has not been checked on the reference desktop yet.
