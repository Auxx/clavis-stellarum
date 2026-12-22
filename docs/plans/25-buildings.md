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

- [x] **1. Placing.** Test that `placeBuilding(state, type, faction, tileX,
tileY, { finished })` adds a building with its size and health from
      `VALUES`, blocks its tiles in the blocked grid and raises the grid's
      version. Implement `Building` as plain data: id, type, faction, top-left
      tile, health, build progress and whether it is finished.
- [x] **2. Routes change.** Test that a unit on its way finds a new path round a
      building placed in front of it (AC-UNT-003.5).
- [x] **3. Damage.** Test that weapons damage a building with the building
      multiplier from values.md, and a gun turret not at all. Implement
      `damageBuilding`.
- [x] **4. Destruction.** Test that a building at zero health is removed at the
      end of the tick, frees its tiles, raises the grid's version and records a
      "destroyed" event (AC-BLD-004.1). Implement it.
- [x] **5. Queries.** Test `buildingAt(tile)`, `buildingsOf(faction, type)` and
      nearest building of a type. Implement them.
- [x] **6. Selection.** Let `pickAt` from #15 also pick the player's buildings,
      but keep them out of boxes (AC-CTL-001.4).

## Notes

- A near miss on a building is measured from its edge (D-13.15).
- Units and buildings share one counter for their ids, `nextId`, so `Selection` (#15)
  can hold either. It was `nextUnitId` before.
- `placeBuilding` throws where a tile is blocked or off the map. Check the place first
  (#27, #28).
- `Building.builtTicks` counts how long a building has been rising (#28).
- `nearestBuilding` takes a list, so that the caller can leave out unfinished ones.
- `MissionState.events` holds what happened in the last tick only. One frame can run
  several ticks, so whoever shows events has to collect them after each tick (#21).
- `MissionInput` (#17) passes buildings to the selection rules too, so a tap selects one.
  Nothing shows that yet (#26).
- `buildingTarget` makes the `Selectable` of a building for `pickAt`.
