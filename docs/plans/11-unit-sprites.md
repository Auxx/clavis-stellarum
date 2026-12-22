# Plan #11: Unit sprites

| Step | Depends on | Implementer | Covers                                            |
| ---- | ---------- | ----------- | ------------------------------------------------- |
| 2    | #7 #10     | Sonnet      | REQ-APP-005, AC-UNT-002.2, A-1.12, D-9.2 to D-9.5 |

The five units are drawn by code in the art set's style (D-9), pre-rendered
once per zoom level and reused (A-1.12). Positions and angles are blended
between ticks.

## Out of scope

- Selection marks and health bars (#18), firing and explosions (#20, #21).

## Files

- `src/app/render/unit-sprites.ts` - one drawing function per unit type
- `src/app/render/sprite-cache.ts`
- `src/app/render/interpolate.ts`
- `src/app/render/canvas-renderer.ts`
- tests next to each file

## Tasks

- [x] **1. Blending.** Test that positions are blended by `alpha`, and angles
      take the shorter way round (from 350° to 10° passes 0°). Implement it.
- [x] **2. Sprite cache.** Test, with a fake canvas factory, that a sprite is
      drawn once per unit type, faction, zoom level and number of soldiers
      shown, then reused, and that changing zoom level drops the old sprites.
      Implement `SpriteCache`.
- [x] **3. Drawing.** Draw rifle infantry, rocket infantry, main tank, harvester
      and mobile camp after the [art set](../../prototypes/art-set/), with three
      shades of each faction's colour (D-9.4), light from the upper left and an
      offset shadow (D-9.3). The tank's turret is a separate sprite that turns
      on its own (D-9.5). A squad draws the number of soldiers `soldiersShown`
      gives (AC-UNT-002.2).
- [x] **4. Friend or enemy.** Mark enemy units with a shape as well as a colour,
      for example a small chevron, so they can be told apart without colour
      (AC-APP-005.3).
- [x] **5. Culling.** Test that units outside the visible tiles are not drawn.
      Implement it in the renderer.
- [x] **6. Check.** Take screenshots at the phone's default zoom, in a
      development scenario with every unit type of both factions, and confirm
      each type can be told apart (AC-APP-005.2). Ask the user to confirm on the
      Pixel 10 Pro.

## Notes

- An angle of 0 points right and angles grow clockwise. The turret's angle is not
  relative to the hull (see `Unit`), so don't draw it inside the hull's rotation.
- Rotate cached sprites when drawing, rather than caching every angle.
