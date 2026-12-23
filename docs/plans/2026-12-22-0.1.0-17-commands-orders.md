# Plan #17: Commands and move orders

| Step | Depends on  | Implementer | Covers                                                          |
| ---- | ----------- | ----------- | --------------------------------------------------------------- |
| 2    | #14 #15 #16 | Main        | REQ-CTL-001 (wiring), AC-CTL-002.1 to 002.6 (move rows), A-1.31 |

The interface sends commands as plain data, and game logic applies them at the
start of the next tick (A-1.31). Taps and clicks select units and give move
and stop orders, and the target is marked straight away.

## Out of scope

- Attack, gather and return orders. The order table is built so #20 and #33
  only add rows.
- The buttons for stop and clearing the selection (#18). This plan provides
  the actions they call.

## Files

- `src/game/commands.ts` - the `Command` type and `applyCommands`
- `src/game/mission.ts` - `tick(state, commands)`
- `src/app/input/order-for-target.ts` - which order a tap gives
- `src/app/input/mission-input.ts` - turns intents into selection and commands
- `src/app/render/target-marks.ts`
- `src/app/render/selection-box.ts` - the box while it is dragged (AC-CTL-001.2), which
  no other plan drew
- tests next to each file

## Tasks

- [x] **1. Commands.** Test that `move` and `stop` commands are applied at the
      start of the next tick, in the order they were sent, that a new order
      replaces the old one (AC-CTL-002.6), that stop drops it (AC-CTL-002.5),
      and that commands naming units that are gone or not the player's are
      ignored. Implement `Command` and `applyCommands`.
- [x] **2. Replay.** Test that running a mission twice with the same seed and
      the same list of commands at the same ticks gives the same state.
      Extend `runTicks` to take such a list.
- [x] **3. Order table.** Test that `orderForTarget` returns a move order for
      free ground. Implement it as a table that later plans extend
      (REQ-CTL-002).
- [x] **4. Selecting and ordering.** Test, by feeding intents, that a tap on the
      player's unit selects it, also on touch with units already selected
      (AC-CTL-002.2); a tap or right click on ground with units selected sends
      a move; a box selects; a double tap selects the type; and a tap on empty
      ground with nothing selected does nothing. Implement `MissionInput`.
- [x] **5. Target marks.** Test that sending an order adds a mark at once, with
      a different shape for moving and attacking, that fades after half a
      second (AC-CTL-002.3). Draw the marks in the renderer in the same frame
      as the order, so the game reacts within 100 ms (AC-CTL-002.4).
- [x] **6. Escape.** Test that Escape clears the selection (AC-CTL-001.6).

## Notes

- The intents come from the recogniser in `CameraInput` (#16), which so far drops
  all but `pan` and `zoom`.
- A `tap` says whether it came from a mouse, because a left click never gives an
  order (AC-CTL-002.1), but a tap by touch does.
- The first tap of a double tap is reported at once, and `doubleTap` comes
  instead of the second. Treat a `doubleTap` that isn't on a unit as a tap, or
  tapping quickly loses orders.
- The selection rules (#15) take `Selectable`s. Make them from the units with the
  radius from #14, whose double is the width and height, and with the position the
  unit is drawn at, blended between ticks, so that a tap hits what the player sees.
- Pass `pickAt` the enemies too. It picks nothing if one is closer (D-13.8).
- `selectSameType` gives nothing for a building, so treat a `doubleTap` on one as a
  tap.
- Call `Selection.dropMissing` when units may have been destroyed.
- `orderMove` (#14) already ignores units that are gone, but not units of the other
  faction. Stopping a unit also means clearing its `travel` and setting its `hold` to
  where it is, or it walks back to its old place.
