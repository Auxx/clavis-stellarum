# Plan #20: Attacking

| Step | Depends on  | Implementer | Covers                                 |
| ---- | ----------- | ----------- | -------------------------------------- |
| 3    | #14 #17 #19 | Sonnet      | REQ-UNT-004, AC-CTL-002.1 (attack row) |

Units attack what they are ordered to, and fire on their own at enemies in
range. A development scenario puts some red units on the map to fight.

## Out of scope

- Buildings as targets (#34). Units attack units only.
- Vision (#36). Until then, every enemy counts as in sight, through one
  `canSee(state, faction, unit)` function that #36 replaces.
- Explosions and removing units (#21).

## Files

- `src/game/combat/attack.ts` - the attack system
- `src/game/combat/choose-target.ts`
- `src/game/commands.ts`, `src/app/input/order-for-target.ts`
- `src/game/scenarios/combat.ts`
- `src/app/render/shots.ts`
- tests next to each file

## Tasks

- [ ] **1. Attack order.** Test that a unit ordered to attack moves until the
      target is in range, fires until the target is destroyed or out of sight,
      then stops, and follows the target if it moves away (AC-UNT-004.1).
      Implement the `attack` command and the attack system.
- [ ] **2. On their own.** Test that a unit with no order fires at an enemy in
      range and doesn't chase one that leaves range (AC-UNT-004.2). Implement
      it.
- [ ] **3. Firing while moving.** Test that a main tank with a move order fires at
      enemies in range, its turret turning while the hull drives on, and that
      infantry with a move order don't fire (AC-UNT-004.3). Implement it.
- [ ] **4. Choosing a target.** Test that a unit choosing its own target picks
      the one it does most damage to, and the nearest of those that are equal
      (AC-UNT-004.4). Implement `chooseTarget`, using the spatial grid.
- [ ] **5. Ordering an attack.** Test that tapping or right-clicking an enemy
      unit with units selected sends an attack, with the attack mark
      (REQ-CTL-002). Add the row to `orderForTarget`.
- [ ] **6. Shots.** Draw a short tracer for rifles and the tank, and a trail for
      rockets, so it is clear who is firing at whom. Shots are effects in the
      renderer, not part of the mission state; game logic only records a
      "fired" event each tick.
- [ ] **7. Combat scenario.** Add `?scenario=combat`, with a few units of each
      side facing each other, for trying combat by hand.

## Notes

- `MissionInput.order` (#17) always makes a `ground` target. Find an enemy under the
  tap there, with the same rule for what is closest as `pickAt`. The attack mark is
  already drawn: a rule returns `mark: 'attack'`.
- The spatial grid (#12) returns ids in cell order. Break exact ties between
  targets by id, so the choice doesn't depend on the grid's layout.
- Fire with `fireAt` from #19. It keeps the time between shots
  (`Unit.nextShotTick`) and refuses to fire at the shooter's own faction. It
  doesn't check range, sight, or whether the shooter and the target are alive.
- In `duel` (#19), everyone alive at the start of a tick gets to fire on it, so the
  order of the units in the state never decides a fight. Do the same here.
- `duel` chooses targets and fires by itself after each tick. Once the attack
  system does that, take it out of `duel`, so that the matchup tests (AC-UNT-005.2
  to 005.4) check the real rules.
- `indexUnits(state)` in `src/game/units/unit-index.ts` gives the spatial grid and a
  map from id to unit. Call it once at the start of the system, because movement has
  changed the positions since it called it (#14).
- `startTravel` sends a unit somewhere without touching its order. `Order` has only
  `move` so far, and a unit's order is cleared when its travel ends, so the attack
  order needs a rule of its own there (`settle` in `movement.ts`).
- Movement turns the turret to where the hull points. Take that over for units that
  have a target.
