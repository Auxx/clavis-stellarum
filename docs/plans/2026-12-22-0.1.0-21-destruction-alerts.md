# Plan #21: Destruction, effects and alerts

| Step | Depends on | Implementer | Covers      |
| ---- | ---------- | ----------- | ----------- |
| 3    | #18 #20    | Sonnet      | REQ-UNT-006 |

Units at zero health are removed with an explosion, and the player hears about
attacks on units that matter.

## Out of scope

- Buildings being destroyed (#25) and attacked (#34). The alerts are built so
  they only need adding to a list.

## Files

- `src/game/combat/destruction.ts`
- `src/game/events.ts` - events of one tick for the renderer and HUD
- `src/app/render/effects.ts`
- `src/app/hud/alerts.ts` (with template and styles)
- tests next to each file

## Tasks

- [x] **1. Removal.** Test that a unit at zero health is removed at the end of
      the tick, after all shots of the tick are counted, that the units aiming
      at it drop their attack, and that a "destroyed" event records where
      (AC-UNT-006.1). Implement it. Test that health never goes up
      (AC-UNT-006.2).
- [x] **2. Explosions.** Draw an explosion where a unit was destroyed, sized by
      unit type. It is an effect in the renderer, not mission state.
- [x] **3. Under attack.** Test that damage to a harvester or mobile camp raises
      an "under attack" event at most once every 10 seconds per unit
      (AC-UNT-006.3). Implement it, with the alerting unit types in one list.
- [x] **4. Alerts.** Component test: an alert names what is under attack and has
      a button that moves the camera there; it disappears after a few seconds.
      Implement it.

## Notes

- #25 made `src/game/events.ts` and the "destroyed" event for buildings. Add the one
  for units to `MissionEvent`.
- `MissionState.events` is emptied at the start of every tick, and one frame can run up
  to 5 ticks (A-1.10). Collect the events after each tick, or some are never shown.
