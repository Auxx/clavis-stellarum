# Plan #35: Flares

| Step | Depends on | Implementer | Covers      |
| ---- | ---------- | ----------- | ----------- |
| 5    | #7 #18 #24 | Sonnet      | REQ-ECO-005 |

Flares from the star cut fuel production for both factions for a while. The
player is warned with a countdown, and the light on the map changes.

## Files

- `src/game/economy/flares.ts`
- `src/app/hud/flare-warning.ts` (with template and styles)
- `src/app/render/lighting.ts`
- tests next to each file

## Tasks

- [x] **1. Schedule.** Test that the first flare starts at the time in `VALUES`,
      and each later one after a gap drawn from the range in `VALUES` with the
      mission's random generator, so the same seed gives the same flares
      (AC-ECO-005.1). Implement the flare schedule in the mission state.
- [x] **2. Effect.** Test that during a flare the fuel production factor is the
      value in `VALUES` for both factions, that it goes back to 1 by itself
      afterwards (AC-ECO-005.3, 005.4), and that nothing takes damage
      (AC-ECO-005.5). Feed the factor into the fuel balance from #24, also where
      `canvas-renderer.ts` works it out to show which buildings are slowed (#26), and
      where `harvesting.ts` works it out for the speed of unloading (#33).
- [x] **3. Warning.** Component test: a countdown appears the warning time before
      each flare, and shows that a flare is under way while it lasts
      (AC-ECO-005.2). Implement it from the HUD state.
- [x] **4. Light.** Tint the map while a flare lasts, fading in and out over a
      second or two (AC-ECO-005.3). Check by eye that units and buildings are
      still easy to read.
