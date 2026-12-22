# Plan #2: Map format and loader

| Step | Depends on | Implementer | Covers                       |
| ---- | ---------- | ----------- | ---------------------------- |
| 1    | -          | Sonnet      | AC-MAP-001.1, A-1.20, A-1.21 |

Maps are written as text grids in the code (A-1.21). A loader checks them with
Zod (A-1.20) and turns them into plain data the game can use.

## Out of scope

- The test map itself (#3).
- Buildings blocking tiles. That is the pathfinding grid's job (#13, #25).

## Files

- `src/game/map/map-data.ts` - the `MapData` type and tile helpers
- `src/game/map/load-map.ts`
- `src/game/map/load-map.spec.ts`

## Tasks

- [ ] **1. Format.** Test that a small grid loads into `MapData` with the right
      width, height and tile kinds. One character per tile:

  | Character | Tile                                       |
  | --------- | ------------------------------------------ |
  | `.`       | Ground                                     |
  | `#`       | Rock: blocks movement and construction     |
  | `s`       | Substrate field                            |
  | `i`       | Ice deposit                                |
  | `B`, `R`  | Blue's start and red's camp: ground        |
  | `1`, `2`  | Route markers, used by raids (#38): ground |

  Implement the Zod schema for a map definition (`name` and `rows`) and
  `loadMap(definition, substratePerTile)`.

- [ ] **2. Errors.** Test that the loader rejects rows of different lengths, an
      unknown character, and a missing or repeated `B` or `R`, with a message
      that names the row and column. Implement the checks.
- [ ] **3. Substrate.** Test that every substrate tile starts with
      `substratePerTile`, and other tiles with 0. Implement it as a plain array
      indexed by tile, so it can change during the mission and be saved.
- [ ] **4. Helpers.** Test `inBounds`, `tileIndex`, `tileAt` and
      `isPassableTerrain` at the edges and corners. Implement them.

## Notes

- Keep `MapData` plain data: numbers and arrays only, so it can be copied with
  `structuredClone` (A-1.13).
- The substrate amount is a parameter, so this plan doesn't wait for #1.
