# Plan #12: Spatial grid

| Step | Depends on | Implementer | Covers |
| ---- | ---------- | ----------- | ------ |
| 2    | -          | Haiku       | A-1.9  |

A grid of cells for finding units near a point quickly, used by movement,
targeting and vision. It is rebuilt from the units each tick and is not part of
the saved state.

## Files

- `src/game/spatial-grid.ts`
- `src/game/spatial-grid.spec.ts`
- `src/game/spatial-grid.bench.ts`

## Tasks

- [x] **1. Building the grid.** Test that `rebuild(grid, items)` places each item
      in the cell under its position, and that rebuilding clears the old
      contents. Implement `SpatialGrid` with a cell size in tiles and the map
      size, reusing its arrays between rebuilds.
- [x] **2. Radius query.** Test that `queryRadius(grid, x, y, r, out)` returns
      exactly the items within `r`, including items on cell borders and at the
      map edges, and none from outside. Implement it, writing ids into `out`
      to avoid allocating.
- [x] **3. Rectangle query.** Test `queryRect` the same way. Implement it.
- [x] **4. Benchmark.** Add a benchmark that rebuilds the grid with 80 units and
      runs 80 radius queries of 7 tiles.

## Notes

- Items are anything with an `id`, `x` and `y`, so units and, later, building
  centres can share it.
- Start with cells of 4 tiles. _(My call.)_ The size only affects speed, so it is
  a constant in `spatial-grid.ts`, not a game value.
