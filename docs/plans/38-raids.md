# Plan #38: Raids

| Step | Depends on | Implementer | Covers                       |
| ---- | ---------- | ----------- | ---------------------------- |
| 6    | #30 #37    | Sonnet      | AC-MIS-002.1 to 002.4, 002.6 |

Red sends raids at set times, alternating between the two routes, at the
nearest of the targets that the mission defines.

## Files

- `src/game/enemy/raids.ts`
- `src/game/enemy/raid-behaviour.ts`
- tests next to each file

## Tasks

- [x] **1. Schedule.** Test that raids start at the times in `VALUES`, including
      the repeating rule for raid 5 and later, with the units listed
      (AC-MIS-002.1). Implement the schedule in the mission state.
- [x] **2. Where raiders come from.** Test that raid infantry leave red's barracks
      and tanks leave its vehicle factory at no cost, and that a raid has no
      infantry if the barracks is gone, and no tanks if the factory is gone
      (AC-MIS-002.2). Use the exits from #30.
- [x] **3. Target.** Test that a raid heads for the player's harvester or
      building nearest to red's camp when it sets out, and picks the next one
      when that target is destroyed (AC-MIS-002.3). Raiders move to the target's
      position and attack once they can see it: an attack order on a target out
      of sight would end at once (AC-UNT-004.1). Test a raid whose target starts
      out of red's sight, with `canSee` replaced by a fake if #36 isn't done.
- [x] **4. Routes.** Test that raids alternate between map markers `1` and `2`,
      passing through the marker on the way (AC-MIS-002.4).
- [x] **5. On the way.** Test that raiders attack blue units and buildings they
      meet in range on the way, then carry on to their target (AC-MIS-002.3).
      Implement it as raid-only behaviour; attack-move is not a player order in
      this version.
- [x] **6. Targets and timer.** Added after the review of the pull request. Test that
      a scenario says what its raids head for, by type or any unit or building, and
      that the timer starts with the first target, stops with the last and starts
      again with the next (AC-MIS-002.3, 002.6). In the test mission the target is
      the substrate refinery. This replaces the harvester or building of task 3.
