# Plan #3: The test map

| Step | Depends on | Implementer | Covers                       |
| ---- | ---------- | ----------- | ---------------------------- |
| 1    | #2         | Sonnet      | AC-MAP-001.1 to AC-MAP-001.5 |

The hand-made 64 × 64 map for the test mission, with tests that check it keeps
the shape the requirements ask for, however often it is edited.

## Out of scope

- Red's camp buildings (#37). Leave room for them around `R`.

## Files

- `src/game/map/test-map.ts`
- `src/game/map/test-map.spec.ts`
- `src/game/map/map-checks.ts` - flood fill and other helpers the tests use

## Tasks

- [x] **1. Size and starts.** Test that the map is 64 × 64, `B` is in the west
      third and `R` in the east third. Draw a first version of the map.
- [x] **2. Routes.** Test that there are two separate routes (AC-MAP-001.3): a
      flood fill from `B` reaches `R` through marker `1` while staying more than
      6 tiles from marker `2`, and the other way round. Shape the rocks so the
      routes are clearly two lanes. Implement the flood fill in `map-checks.ts`.
- [x] **3. Substrate fields.** Test that there are exactly three connected
      substrate fields: one of 25 tiles within 12 tiles of `B`, one of 25 tiles
      within 12 tiles of `R`, and one of 40 tiles nearer the middle
      (values.md). Add them.
- [x] **4. Ice deposits.** Test that there are exactly three ice deposits, each
      a 2 × 2 block so a water pump fits (values.md), one near `B`, one near `R`
      and one in the middle (AC-MAP-001.5). Test that the one near `B` lies
      entirely within 8 tiles of the edge of a camp centre centred on `B`, so a
      camp deployed at the start can always build a pump. Add them.
- [x] **5. Room to build.** Test that a 3 × 3 camp centre fits on free ground
      within 4 tiles of `B`, and that there is an open area of at least 14 × 14
      tiles around `R` for red's camp. Adjust the map.

## Notes

- Field sizes come from `VALUES` if #1 is done; otherwise use the numbers in
  values.md and switch to `VALUES` when it is.
- Keep a few narrow passages two tiles wide, so movement through gaps
  (AC-UNT-003.4) can be tried on the real map.
- The map checks measure distances in a straight line, except the 8 tiles from
  the camp centre's edge, where a diagonal step counts as one. #28 settles how
  the game itself measures that range. _(My call.)_
