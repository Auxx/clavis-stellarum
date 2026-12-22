# Plan #8: Camera controls

| Step | Depends on | Implementer | Covers                            |
| ---- | ---------- | ----------- | --------------------------------- |
| 1    | #6 #7      | Main        | AC-MAP-002.1, AC-MAP-002.2, A-1.6 |

The player moves and zooms the map with touch, mouse and keyboard. Input goes
through a pointer tracker and gesture recogniser built on Pointer Events
(A-1.6), designed so #16 can add taps, long presses and boxes without a rewrite.

## Out of scope

- Taps, long presses, boxes and right clicks (#16).

## Files

- `src/app/input/pointer-tracker.ts` - the active pointers and their history
- `src/app/input/gesture-recogniser.ts` - turns pointer events into intents
- `src/app/input/keyboard-pan.ts`
- `src/app/input/camera-input.ts` - applies intents to the camera
- `src/app/render/camera.ts` - `roundZoom`, against shimmer
- `src/app/render/frame-loop.ts` - tells how long a frame took
- tests next to each file, and `e2e/mission-screen.spec.ts`

## Tasks

- [x] **1. Pointer tracker.** Test that it follows several pointers by id,
      through down, move, up and cancel, and forgets them afterwards.
      Implement it over plain event objects (`id`, `kind`, `x`, `y`,
      `button`, `pointerType`, `timeMs`), so tests don't need a browser.
- [x] **2. Drag and pinch on touch.** Test, with event sequences, that one finger
      dragging produces pan intents, and two fingers produce zoom intents
      around their midpoint, with panning as the midpoint moves. Lifting one
      finger goes back to panning without a jump. Implement it.
- [x] **3. Mouse.** Test that dragging with the middle button pans and the wheel
      zooms at the pointer, including Ctrl + wheel from a touchpad pinch.
      Implement it.
- [x] **4. Keyboard.** Test that holding the arrow keys or WASD pans at a speed
      in screen pixels per second, so the speed feels the same at every zoom,
      and that letting go stops. Implement `KeyboardPan`, applied in the frame
      loop.
- [x] **5. Wiring.** Connect pointer, wheel and key events on the mission screen
      to the recogniser and the camera, clamping after each change. Capture the
      pointer on down. e2e test: the wheel over the canvas doesn't scroll the
      page.

## Notes

- Keep the recogniser a pure state machine that takes events and returns
  intents. #16 adds states to it.
- `pan` moves the camera, so pass the pointer's movement negated. Never pass
  `zoomAt` a factor that isn't a number, such as 0 / 0 when both fingers report
  the same point: the camera can't recover from it.
- Pinches are worked out once per frame, from both fingers together. Browsers
  report one finger at a time, and taking each on its own changes the zoom at its
  limits when two fingers move in parallel.
- After dragging or pinching past a limit, turning back moves the map at once,
  rather than when the fingers are back where the limit was reached. Decide on the
  phone whether that feels right.
- Try it on the Pixel 10 Pro before calling the plan done. Pinch zoom should
  feel locked to the fingers.
- At zooms that aren't whole numbers of pixels per tile, a terrain chunk was drawn
  a pixel wider or narrower than its cached canvas while panning, which did
  shimmer. `roundZoom` rounds a zoom 100 ms after its last change, so that chunks
  are a whole number of device pixels wide (D-12.5).
