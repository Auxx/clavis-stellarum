# Plan #16: Pointer gestures

| Step | Depends on | Implementer | Covers                                                          |
| ---- | ---------- | ----------- | --------------------------------------------------------------- |
| 2    | #8         | Main        | AC-CTL-001.2, 001.3, 001.5, AC-CTL-003.1, 003.2, NF-1.2, NF-1.3 |

The gesture recogniser from #8 learns taps, double taps, long presses, boxes and
right clicks, and tells them apart from moving the map, so the player never
gives an order by accident.

## Out of scope

- What a tap selects or orders (#15, #17). This plan only produces intents.
- Buttons over the map (AC-CTL-003.3), which are tested in #18.

## Files

- `src/app/input/gesture-recogniser.ts`
- `src/app/input/camera-input.ts` - passes on the time, and stops the context
  menu
- tests next to each file, and `e2e/mission-screen.spec.ts`

## Tasks

- [x] **1. Tap and double tap.** Test that a touch or left click that stays
      within 10 CSS pixels and ends quickly is a tap, and two taps within 300 ms
      and 20 pixels are a double tap (AC-CTL-001.5). Implement it.
- [x] **2. Drag means pan.** Test that a touch moving more than 10 pixels before
      a long press is recognised only pans, until the finger lifts
      (AC-CTL-003.1). Adjust #8's pan handling to wait for the 10 pixels.
- [x] **3. Long press and box on touch.** Test that holding still for 500 ms
      starts a box, which follows the finger and ends when it lifts, and that
      the box selection button makes the next drag a box straight away
      (AC-CTL-001.3). Implement it.
- [x] **4. Second finger.** Test that a second finger during a box cancels it
      and starts a pinch (AC-CTL-003.2). Implement it.
- [x] **5. Mouse.** Test that dragging with the left button more than 4 pixels
      draws a box (AC-CTL-001.2) and a right click is an order intent. Stop the
      browser's context menu on the canvas. Implement it.

## Notes

- The times and distances (300 ms, 500 ms, 20 px, 4 px) are _(My call.)_. Keep
  them in one object, and tune them on the Pixel 10 Pro.
- `PointerTracker` (#8) follows one mouse button at a time, the first one
  pressed, and keeps where and when each pointer went down. The recogniser only
  answers to events, so a long press also needs to be told that time has passed.
  Do that from `CameraInput.update`, which runs once per frame.
- The limits are `GESTURE_LIMITS`, and D-13 has the rules the plan left open.
- `CameraInput` leaves out the intents that aren't about the camera. #17 passes
  them on, and #18 sets `boxNext` from the box selection button.
