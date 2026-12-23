# Plan #6: Camera model

| Step | Depends on | Implementer | Covers                            |
| ---- | ---------- | ----------- | --------------------------------- |
| 1    | -          | Sonnet      | AC-MAP-002.2 to 002.4 (the maths) |

The camera's maths as plain functions: converting between screen and map
coordinates, moving, zooming around a point and staying on the map. Input and
drawing come later (#7, #8).

## Out of scope

- Reading pointer or keyboard input (#8).
- The button that returns the camera to the camp (#18).

## Files

- `src/app/render/camera.ts`
- `src/app/render/camera.spec.ts`

## Tasks

- [x] **1. Coordinates.** Test that `worldToScreen` and `screenToWorld` undo each
      other, and that the camera's centre is at the middle of the viewport.
      Implement `Camera` as plain data: centre in tiles, zoom in CSS pixels per
      tile, and the viewport size in CSS pixels.
- [x] **2. Moving.** Test that `pan` by a number of screen pixels moves the
      centre by the matching number of tiles at any zoom. Implement it.
- [x] **3. Zooming around a point.** Test that `zoomAt(camera, factor, point, map)`
      keeps the map point under `point` in the same place on the screen, and
      that zoom stays between its limits (AC-MAP-002.2). Implement it.
- [x] **4. Staying on the map.** Test that after any pan or zoom the view doesn't
      go past the map's edges, and that a map smaller than the view is centred
      (AC-MAP-002.3). Implement `clampCamera`.
- [x] **5. Starting zoom.** Test that a viewport whose shorter side is under 600
      CSS pixels starts zoomed in closer than a desktop one (AC-MAP-002.4,
      NF-1.4). Implement `initialCamera(viewport, centre)`.
- [x] **6. Visible tiles.** Test that `visibleTileRange` returns the tiles on
      screen plus a margin of one, clipped to the map. Implement it for culling
      in #7.

## Notes

- Start with 40 CSS pixels per tile on phones and 24 on desktops, zoomable from
  "whole map fits" to 64. _(My call.)_ Tune these after trying them on the
  reference devices.
- `zoomAt` and `pan` return a new camera that may look past the map's edges, and
  `initialCamera` doesn't know the map. Callers (#7, #8) follow each of them, and
  every change of viewport size, with `clampCamera`.
