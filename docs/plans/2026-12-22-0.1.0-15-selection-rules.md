# Plan #15: Selection rules

| Step | Depends on | Implementer | Covers                                               |
| ---- | ---------- | ----------- | ---------------------------------------------------- |
| 2    | #6 #10     | Sonnet      | AC-CTL-001.1, 001.2, 001.4, 001.5, 001.8 (the rules) |

The rules for what a tap, a box or a double tap selects, as plain functions.
Gestures that produce them come in #16, and the wiring in #17.

## Out of scope

- Recognising gestures (#16) and drawing selection marks (#18).
- Buildings. The functions take anything with a position and a size, so
  buildings can join in #25.

## Files

- `src/app/input/selection.ts`
- `src/app/input/selection.spec.ts`

## Tasks

- [x] **1. Tap.** Test that `pickAt` returns the player's unit under the point,
      the nearest one within 22 CSS pixels if none is under it, and nothing
      otherwise, at different zoom levels (AC-CTL-001.1, 001.8). Implement it.
- [x] **2. Box.** Test that `boxSelect` returns the player's units inside a
      screen rectangle drawn in any direction, never enemy units, and never
      buildings (AC-CTL-001.2, 001.4). Implement it.
- [x] **3. Same type.** Test that `selectSameType` returns all the player's units
      of the tapped unit's type that are on screen (AC-CTL-001.5). Implement
      it.
- [x] **4. Selection state.** Test that the selection drops units that no longer
      exist. Implement a small `Selection` holding unit ids, which the HUD can
      read as a signal later.

## Notes

- The rules this plan left open are D-13.7 to D-13.10.
- The functions take `Selectable`: a kind, an id, a type, a faction, a middle and a
  size. The caller makes these from units, because the sizes of units come with #14
  and the place a unit is drawn at is only known to the interface.
