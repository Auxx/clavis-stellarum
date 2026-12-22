# Plan #18: Mission HUD

| Step | Depends on | Implementer | Covers                                                                             |
| ---- | ---------- | ----------- | ---------------------------------------------------------------------------------- |
| 2    | #5 #11 #17 | Sonnet      | AC-CTL-001.3, 001.6, 001.7, AC-CTL-002.5, AC-CTL-003.3, AC-MAP-002.5, AC-APP-003.4 |

The first interface over the map: buttons for touch players, and marks that
show what is selected and how healthy it is.

## Out of scope

- Resources (#32), construction (#29) and production (#31).

## Files

- `src/app/hud/action-bar.ts` (with template and styles)
- `src/app/hud/hud-state.ts` - a snapshot of the mission for the HUD, updated a few times a second
- `src/app/render/selection-marks.ts`
- tests next to each file, and `e2e/hud.spec.ts`

## Tasks

- [x] **1. HUD state.** Test that the snapshot is updated a few times a second,
      not every frame (A-1.11), and holds what the buttons need: whether
      anything is selected and where the camp centre or mobile camp is.
      Implement it with signals.
- [x] **2. Buttons.** Component test: the action bar has buttons to clear the
      selection (AC-CTL-001.6), stop (AC-CTL-002.5), switch on box selection
      (AC-CTL-001.3) and return the camera to the camp (AC-MAP-002.5), and the
      selection buttons are disabled with nothing selected. Implement it with
      buttons of at least 44 × 44 CSS pixels inside the safe area
      (AC-APP-003.4). Show the box selection button only on touch devices.
- [x] **3. Camera home.** Test that the home button centres on the player's first
      camp centre, or on the mobile camp if there is none. Implement it.
- [x] **4. Selection marks.** Draw a mark under each selected unit and a health
      bar above it (AC-CTL-001.7). Check by eye at phone and desktop zoom.
- [x] **5. e2e.** On the phone, select a unit, press stop, and check the unit is
      still selected and hasn't moved; press clear, and check it is not.
- [x] **6. Buttons and the map.** e2e test, on desktop and phone: pressing, or
      dragging from, a button over the map doesn't pan, select or order
      (AC-CTL-003.3). Make sure interface elements stop the events reaching the
      canvas.

## Notes

- `MissionInput` (#17) has the actions for the buttons, `clearSelection()` and
  `stop()`, and holds the `selection`. It is made in `mission-screen.ts`.
- The box selection button sets `boxNext` on the recogniser (#16), which is
  private in `CameraInput` so far. The recogniser clears it when a box is
  finished, so a button that shows whether it is on has to read it again then.
- There are no camp centres before #25, so the camp button only finds the mobile
  camp. #27 adds the camp centre (AC-MAP-002.5).
