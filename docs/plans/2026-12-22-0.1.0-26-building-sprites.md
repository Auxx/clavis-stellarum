# Plan #26: Building sprites

| Step | Depends on     | Implementer | Covers                                                |
| ---- | -------------- | ----------- | ----------------------------------------------------- |
| 4    | #7 #11 #24 #25 | Sonnet      | REQ-APP-005, AC-BLD-002.5, AC-ECO-004.5, AC-CTL-001.7 |

The seven mission buildings are drawn by code in the art set's style, with
their state visible: rising while being constructed, slowed or dark when fuel
falls short.

## Out of scope

- Buildings remembered under fog (#36).

## Files

- `src/app/render/building-sprites.ts`
- `src/app/render/canvas-renderer.ts`
- `src/game/scenarios/buildings.ts` - a development scenario with every building
- tests next to each file

## Tasks

- [x] **1. Drawing.** Draw the camp centre, fuel plant, substrate refinery, water
      pump, barracks, vehicle factory and gun turret, in each faction's shades,
      cached like unit sprites (#11). The turret's gun turns on its own.
- [x] **2. Rising.** Draw an unfinished building rising with its build progress,
      for example as a frame filling in from the ground (AC-BLD-002.5). Test the
      cache key includes the progress step, rounded so few sprites are made.
- [x] **3. Fuel state.** Draw fuelled buildings normally at full fuel, dimmer when
      slowed, and dark when stopped (AC-ECO-004.5). Test the state comes from
      the fuel balance (#24).
- [x] **4. Marks.** Draw the selection mark, the health bar and the enemy
      marker for buildings, as for units (AC-CTL-001.7, AC-APP-005.3).
- [x] **5. Check.** Add `?scenario=buildings` with every building for both
      factions, finished and rising. Take screenshots at the phone's default
      zoom and confirm each type can be told apart (AC-APP-005.2).

## Notes

- A `Scenario` can only hold units so far. Give it buildings too, placed with
  `placeBuilding` (#25), which `createMission` calls.
