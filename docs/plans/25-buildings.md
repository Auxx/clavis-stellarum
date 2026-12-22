# Plan #25: Buildings in the mission state

| Step | Depends on      | Implementer | Covers                                 |
| ---- | --------------- | ----------- | -------------------------------------- |
| 4    | #10 #13 #15 #19 | Sonnet      | AC-BLD-004.1, AC-UNT-003.5 (buildings) |

Buildings become part of the mission state. They take up tiles, which blocks
movement and makes moving units look for a new route, take damage, and free
their tiles when destroyed.

## Out of scope

- Constructing (#28) and deploying (#27). Tests and scenarios place finished
  buildings directly.
- Drawing (#26) and attacking buildings from the interface (#34).

## Files

- `src/game/buildings/building.ts` - `Building`, `placeBuilding`, footprint helpers
- `src/game/buildings/destruction.ts`
- `src/game/buildings/queries.ts` - `buildingAt`, `buildingsOf`, nearest of a type
- tests next to each file

## Tasks

- [ ] **1. Placing.** Test that `placeBuilding(state, type, faction, tileX,
tileY, { finished })` adds a building with its size and health from
      `VALUES`, blocks its tiles in the blocked grid and raises the grid's
      version. Implement `Building` as plain data: id, type, faction, top-left
      tile, health, build progress and whether it is finished.
- [ ] **2. Routes change.** Test that a unit on its way finds a new path round a
      building placed in front of it (AC-UNT-003.5).
- [ ] **3. Damage.** Test that weapons damage a building with the building
      multiplier from values.md, and a gun turret not at all. Implement
      `damageBuilding`.
- [ ] **4. Destruction.** Test that a building at zero health is removed at the
      end of the tick, frees its tiles, raises the grid's version and records a
      "destroyed" event (AC-BLD-004.1). Implement it.
- [ ] **5. Queries.** Test `buildingAt(tile)`, `buildingsOf(faction, type)` and
      nearest building of a type. Implement them.
- [ ] **6. Selection.** Let `pickAt` from #15 also pick the player's buildings,
      but keep them out of boxes (AC-CTL-001.4).

## Notes

- `pickAt` measures a near miss from a target's middle (D-13.7), which is far behind
  the edge of a building. A tap just outside an enemy building can therefore select
  the player's unit nearby instead of attacking. Decide how to measure it for
  buildings.
- `Selection` (#15) holds bare ids, so a unit and a building must never have the same
  one. Number them together, or change what it holds.
