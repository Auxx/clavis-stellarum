# Plan #37: Red's camp and guards

| Step | Depends on | Implementer | Covers                            |
| ---- | ---------- | ----------- | --------------------------------- |
| 6    | #26 #34    | Sonnet      | AC-MIS-001.2, 001.3, AC-MIS-002.5 |

The test mission gets red's finished camp and its guards, who defend it and
return to their places afterwards.

## Out of scope

- Raids (#38).

## Files

- `src/game/scenarios/test-mission.ts`
- `src/game/enemy/guards.ts`
- tests next to each file

## Tasks

- [x] **1. Red's camp.** Test that the test mission starts red with a finished
      camp centre, two fuel plants, a barracks, a vehicle factory and three gun
      turrets, on free tiles round `R` (AC-MIS-001.2). Lay the camp out so the
      turrets cover the ways in from both routes.
- [x] **2. Guards.** Test that red starts with two main tanks, two squads of rifle
      infantry and two squads of rocket infantry, each with a post near the
      camp (AC-MIS-001.3). Implement it.
- [x] **3. Defending.** Test that guards attack a blue unit that comes within 10
      tiles of red's camp centre, or that damages any red building or guard,
      and go back to their posts when no such enemy is left (AC-MIS-002.5).
      Implement it as a system for red only.
- [x] **4. Not too far.** Test that guards give up a chase more than 15 tiles from
      the camp centre, so they can't be pulled across the map. _(My call.)_
      Record both distances in values.md.
- [x] **5. Fuel.** Test that red's two fuel plants cover its buildings, and that
      the fuel rules apply to red as to blue (AC-ECO-004.6).

## Notes

- A scenario places every unit relative to `B`, also red's (#10). Decided here:
  units and buildings take an optional `from: 'red'`, which measures `dx` and `dy`
  from `R` instead. Red's units that are `guard: true` get a `guardPost` where
  they start.
