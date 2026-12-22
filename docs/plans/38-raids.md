# Plan #38: Raids

| Step | Depends on | Implementer | Covers                |
| ---- | ---------- | ----------- | --------------------- |
| 6    | #30 #37    | Sonnet      | AC-MIS-002.1 to 002.4 |

Red sends raids at set times, alternating between the two routes, at the
player's nearest harvester or building.

## Files

- `src/game/enemy/raids.ts`
- `src/game/enemy/raid-behaviour.ts`
- tests next to each file

## Tasks

- [ ] **1. Schedule.** Test that raids start at the times in `VALUES`, including
      the repeating rule for raid 5 and later, with the units listed
      (AC-MIS-002.1). Implement the schedule in the mission state.
- [ ] **2. Where raiders come from.** Test that raid infantry leave red's barracks
      and tanks leave its vehicle factory at no cost, and that a raid has no
      infantry if the barracks is gone, and no tanks if the factory is gone
      (AC-MIS-002.2). Use the exits from #30.
- [ ] **3. Target.** Test that a raid heads for the player's harvester or
      building nearest to red's camp when it sets out, and picks the next one
      when that target is destroyed (AC-MIS-002.3). Raiders move to the target's
      position and attack once they can see it: an attack order on a target out
      of sight would end at once (AC-UNT-004.1). Test a raid whose target starts
      out of red's sight, with `canSee` replaced by a fake if #36 isn't done.
- [ ] **4. Routes.** Test that raids alternate between map markers `1` and `2`,
      passing through the marker on the way (AC-MIS-002.4).
- [ ] **5. On the way.** Test that raiders attack blue units and buildings they
      meet in range on the way, then carry on to their target (AC-MIS-002.3).
      Implement it as raid-only behaviour; attack-move is not a player order in
      this version.
