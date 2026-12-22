# Plan #10: Units in the mission state

| Step | Depends on | Implementer | Covers                                 |
| ---- | ---------- | ----------- | -------------------------------------- |
| 2    | #1 #4 #9   | Sonnet      | REQ-UNT-001, REQ-UNT-002, AC-MIS-001.1 |

Units become part of the mission state, and missions are created from
scenarios. The test mission starts with blue's units.

## Out of scope

- Moving (#14), fighting (#19, #20) and drawing (#11).
- Red's units (#37).

## Files

- `src/game/units/unit.ts` - `Unit`, `createUnit`, `soldiersShown`. `Faction` is
  already in `src/game/faction.ts` (#24)
- `src/game/scenarios/scenario.ts` - the `Scenario` type and the list of scenarios
- `src/game/scenarios/test-mission.ts`
- `src/game/mission.ts`
- tests next to each file

## Tasks

- [x] **1. Units.** Test that `createUnit(state, type, faction, x, y)` gives a
      unit with the next id, full health from `VALUES` and no order, and adds
      it to the state. Implement `Unit` as plain data: id, type, faction,
      position and previous position in tiles, hull and turret angles, health
      and order.
- [x] **2. Same values for both factions.** Test that a red and a blue unit of the
      same type have the same values (AC-UNT-001.1).
- [x] **3. Squads.** Test that `soldiersShown` is 4 at full health and 1 below a
      quarter, with 3 and 2 in between, and that a squad is one unit
      (AC-UNT-002.1, 002.2). Implement it.
- [x] **4. Interpolation.** Test that each tick first copies every unit's
      position and angles into the previous ones, so the renderer can blend
      between ticks (A-1.10). Implement it as the first system in `tick`.
- [x] **5. Scenarios.** Test that `createMission` takes a scenario, and that the
      test mission starts blue with one mobile camp, two squads of rifle
      infantry and one main tank, on free ground near `B` (AC-MIS-001.1).
      Implement the scenario list with the test mission, and use it in the
      mission screen.
- [x] **6.** Show the number of units in the debug overlay (#9): `FrameLoop`
      passes a fixed 0 to `FrameStats.recordFrame` until then.

## Notes

- The scenario list is also how development scenarios are started, with
  `?scenario=name` (#20, #22).
