# Plan #33: Harvesting

| Step | Depends on  | Implementer | Covers                                             |
| ---- | ----------- | ----------- | -------------------------------------------------- |
| 4    | #14 #21 #28 | Main        | REQ-ECO-002, AC-CTL-002.1 (gather and return rows) |

Harvesters gather substrate from fields on their own and bring it to a
refinery. Fields shrink as they are used and never regrow.

## Out of scope

- Known fields under fog (#36). Until then every field is known, through the
  `isRevealed` function from #28.

## Files

- `src/game/economy/harvesting.ts` - the harvester's states and the harvesting system
- `src/game/economy/refinery-dock.ts` - which harvester is unloading and who waits
- `src/game/path/nearest-tile.ts` - the nearest field tile or refinery by walking distance
- `src/game/commands.ts`, `src/game/mission.ts`, `src/game/events.ts`
- `src/app/input/order-for-target.ts`, `src/app/input/mission-input.ts`
- `src/app/render/terrain-cache.ts`, `src/app/render/terrain-art.ts`
- `src/app/hud/alerts.ts`
- tests next to each file

## Tasks

- [x] **1. The loop.** Test that a harvester with no order goes to the nearest
      known field tile with substrate, gathers a full load in the time in
      `VALUES`, goes to the nearest refinery, unloads, and repeats
      (AC-ECO-002.1). Implement it as states: looking, going to the field,
      gathering, returning, waiting to unload, unloading.
- [x] **2. Counting.** Test that substrate is added only when unloading finishes,
      that unloading is slowed by the fuel efficiency, and that a harvester
      destroyed on the way loses its load (AC-ECO-002.2, 002.6).
- [x] **3. Fields shrink.** Test that each tile loses what is gathered from it,
      and that an empty tile becomes ground for good (AC-ECO-002.3). Draw the
      substrate on a tile smaller as it empties, by redrawing that tile's
      terrain chunk when its amount crosses a step. What a tile draws reaches up
      to 2 tiles into the next chunk (#7), so near an edge redraw that one too.
- [x] **4. Empty fields.** Test that a harvester whose field runs out moves to the
      next nearest known field, and that with none left it waits and the
      player gets an alert (AC-ECO-002.4).
- [x] **5. Sharing.** Test that four harvesters on one field and one refinery all
      keep delivering for 5 minutes without getting stuck (AC-ECO-002.5). Only
      one harvester unloads at a refinery at a time; the others wait nearby.
- [x] **6. Orders.** Test that tapping a field with harvesters selected sends
      them to gather there, tapping the player's refinery sends them to unload
      there, and other selected units just move (REQ-CTL-002). Add the rows to
      `orderForTarget`.
- [x] **7. Under attack.** Check that the alert from #21 fires for harvesters.
