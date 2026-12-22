# Plan #7: Renderer and terrain

| Step | Depends on  | Implementer | Covers                                            |
| ---- | ----------- | ----------- | ------------------------------------------------- |
| 1    | #3 #4 #5 #6 | Main        | AC-MAP-002.4, A-1.4, A-1.10, A-1.12, D-9.1, D-9.3 |

The mission screen draws the test map with Canvas 2D, behind the small
`Renderer` interface (A-1.4). A frame loop advances the clock, runs ticks and
draws. Terrain is drawn once per zoom level into cached chunks (A-1.12).

## Out of scope

- Units and buildings (#11, #26), fog (#36) and flare light (#35).
- Moving the camera by input (#8). The camera starts centred on blue's start
  and stays there.

## Files

- `src/app/render/renderer.ts` - the `Renderer` interface and `FrameInput`
- `src/app/render/canvas-renderer.ts`
- `src/app/render/terrain-cache.ts` - the chunks, and when to redraw them
- `src/app/render/terrain-art.ts` - draws the terrain of one chunk
- `src/app/render/terrain-outline.ts` - finds the edges of rocks and fields
- `src/app/render/palette.ts` - colours taken from the [art set](../../prototypes/art-set/)
- `src/app/render/frame-loop.ts`
- `src/app/screens/mission-screen.ts`
- tests next to each file, and `e2e/mission-screen.spec.ts`

## Tasks

- [x] **1. Interface.** Define `Renderer` with `resize` (width, height and
      device pixel ratio) and `render(frame)`, where the frame holds the camera,
      the mission state and `alpha`. There is no copy of the previous state:
      units carry their own previous positions (#10). Sprites are handed over as
      drawn canvases, so PixiJS could replace the renderer (A-1.4).
- [x] **2. Terrain chunks.** Test, with a fake canvas factory, that the terrain
      cache draws 16 × 16-tile chunks only when they are first visible, reuses
      them on the next frame, and redraws them when the zoom moves to another
      level. Implement `TerrainCache`. While a zoom gesture is in progress,
      cached chunks are scaled; they are redrawn once it settles.
- [x] **3. Terrain look.** Draw ground, rock, substrate and ice in the art set's
      flat style, with light from the upper left and soft offset shadows under
      rocks (D-9.3). Check by eye on desktop and phone sizes. Keep the colours
      in `palette.ts`.
- [x] **4. Sharp on every screen.** Test that `resize` sizes the canvas in device
      pixels and scales drawing by the device pixel ratio. Implement it, with a
      `ResizeObserver` in the mission screen.
- [x] **5. Frame loop.** Test, with a fake `requestAnimationFrame` and fake
      times, that the loop advances the clock, runs the ticks it asks for,
      renders once per frame and stops when the mission screen is destroyed.
      Implement `FrameLoop`.
- [x] **6. Starting view.** e2e test: after pressing start, the canvas is not
      blank (sampled pixels differ). The camera starts centred on `B`, as far as
      the map's edges allow, closer on the phone than on the desktop
      (AC-MAP-002.4).

## Notes

- Use the test map from #3 and `createMission` from #4 directly for now. A
  scenario list comes in #10.
- Create the camera with `initialCamera` once the canvas has its real size,
  because an empty viewport counts as a phone's. Pass the middle of the start
  tile (x + 0.5, y + 0.5), then call `clampCamera`. On a wide desktop the whole
  width of the map is on screen, so `B` is left of the middle.
- Keep every allocation out of the per-frame path where it is easy to: reuse
  objects for the frame input.
- A chunk is drawn with at most 128 device pixels per tile and scaled up beyond
  that, and chunks off the screen are forgotten above 128 MB, so that a phone
  doesn't run out of memory (D-9.6). After a zoom settles, one chunk is redrawn
  per frame.
- `TerrainCache` expects the terrain not to change. #33 adds a way to redraw a
  chunk when a field runs out. What a tile draws can reach up to 2 tiles into the
  next chunk, so a change near an edge affects both.
