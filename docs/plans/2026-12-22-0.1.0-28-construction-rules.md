# Plan #28: Construction rules

| Step | Depends on | Implementer | Covers                                                           |
| ---- | ---------- | ----------- | ---------------------------------------------------------------- |
| 4    | #24 #27    | Sonnet      | AC-BLD-002.2, 002.3, 002.5 to 002.10, AC-BLD-004.3, AC-ECO-001.2 |

The rules for constructing buildings near a camp centre: what is available,
where it may go, how it rises, and what cancelling returns.

## Out of scope

- The menu and placing by hand (#29).
- Revealed ground (#36). Until then, every tile counts as revealed, through one
  `isRevealed(state, faction, tile)` function that #36 replaces.

## Files

- `src/game/buildings/availability.ts`
- `src/game/buildings/placement.ts`
- `src/game/buildings/construction.ts` - the construction system and its commands
- tests next to each file

## Tasks

- [x] **1. What is available.** Test that each building is available only while
      the player owns a finished building it needs, as in the table in
      AC-BLD-002.2, and that `availability` says what is missing. Implement it.
- [x] **2. Where it may go.** Test that `canPlace` allows only free, revealed
      tiles within 8 tiles of the edge of one of the player's finished camp
      centres, and a water pump only where all four tiles are one ice deposit
      (AC-BLD-002.3). Implement it, returning the blocked tiles for the
      preview.
      Test that it also refuses a place that closes the last way between two
      parts of the map, unless every part cut off is a pocket of at most 16
      tiles (AC-BLD-002.10, D-18.7), and that `checkDeploy` (#27) refuses the
      same. `push-aside.ts` already finds the parts before and after a building.
      Its preview asks every frame, so don't search the map again unless the
      place or the blocked tiles have changed.
- [x] **3. Starting.** Test that the `construct` command takes the full cost
      at once (AC-ECO-001.2), places an unfinished building, moves units aside
      (AC-BLD-002.8), and is refused if the player can't afford it, the
      building isn't available, or the place isn't allowed. Implement it.
- [x] **4. One at a time.** Test that each camp centre constructs one building at
      a time, and that a second order near the same camp centre is refused
      while the first rises (AC-BLD-002.6). The building belongs to the nearest
      camp centre whose area holds it.
- [x] **5. Rising.** Test that the building finishes after its build time, does
      nothing until then, and can be damaged while it rises (AC-BLD-002.5).
- [x] **6. Cancelling.** Test that cancelling an unfinished building removes it,
      frees its tiles and returns its full cost (AC-BLD-002.7). Test that the
      command is refused for a camp centre that is still deploying, because
      deploying can't be undone (AC-BLD-001.3).
- [x] **7. Refinery.** Test that a finished refinery comes with one harvester,
      placed next to it (AC-BLD-002.9).
- [x] **8. Losing the camp centre.** Test that, after a camp centre is
      destroyed, nothing new can be placed in its area unless another camp
      centre covers it, while finished buildings keep working (AC-BLD-004.3).
      A building that was rising for it stops rising and stays unfinished.
      _(My call.)_ Record it in decisions.md.
