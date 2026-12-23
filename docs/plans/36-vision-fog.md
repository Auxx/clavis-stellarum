# Plan #36: Vision and fog

| Step | Depends on              | Implementer | Covers                                                            |
| ---- | ----------------------- | ----------- | ----------------------------------------------------------------- |
| 5    | #11 #20 #22 #25 #28 #33 | Main        | REQ-MAP-003, AC-UNT-004.1 (out of sight), AC-BLD-002.3 (revealed) |

Each faction sees only what its units and buildings can see. Terrain stays
revealed once seen, enemy units show only while in sight, and enemy buildings
are remembered as they last looked.

## Files

- `src/game/vision.ts` - what each faction sees now, has seen before and remembers
- `src/game/combat/attack.ts`, `src/game/buildings/placement.ts`, `src/game/economy/harvesting.ts`
- `src/app/render/fog.ts`
- `src/app/render/remembered-buildings.ts` - draws what `vision.ts` remembers
- tests next to each file, and `src/game/vision.bench.ts`

## Tasks

- [x] **1. Seeing.** Test that a unit or building reveals the tiles within its
      vision from `VALUES`, that tiles stay revealed after it leaves, and that
      they stop being in sight (AC-MAP-003.1). Implement a count of watchers per
      tile and a revealed flag per tile, for each faction, updated only when a
      unit crosses into another tile.
- [x] **2. Enemy units.** Test that `canSee` is true only for enemy units on
      tiles in sight (AC-MAP-003.2). Replace the placeholder from #20.
- [x] **3. Fighting.** Test that units don't choose targets out of sight
      (AC-MAP-003.4), and that an attack order ends when its target leaves
      sight (AC-UNT-004.1). Test that tapping where an unseen enemy stands
      gives a move order, and that the enemy doesn't keep `pickAt` (#15) from
      selecting the player's unit next to it.
- [x] **4. Revealed ground.** Test that buildings can be placed only on revealed
      ground (AC-BLD-002.3), and harvesters know only revealed fields
      (AC-ECO-002.1). Replace the placeholder `isRevealed` from #28.
- [x] **5. Remembered buildings.** Test that an enemy building that has been
      seen stays drawn as it last looked, including when it was destroyed out of
      sight, until the player sees that place again (AC-MAP-003.3). Keep each
      faction's remembered buildings in the mission state as plain data, so a
      saved mission keeps them (A-1.13). The renderer only draws them.
- [x] **6. Fog.** Draw unrevealed tiles dark and revealed tiles out of sight
      dimmed, with soft edges, using a small mask canvas scaled up. Hide enemy
      units out of sight.
- [x] **7. Benchmark.** Benchmark vision in the stress scenario (#22), and keep
      the tick within its budget.

## Notes

- `canSee` and `isRevealed` are now in `src/game/vision.ts`. The placeholders are gone.
- `look` updates what is in sight, after movement. `rememberBuildings` runs at the end of the
  tick, after what was destroyed is removed.
- Tests of other rules use `missionOn`, where everything is in sight. Use `coveredMissionOn`
  for a mission in which each faction sees only what its own can see. `Scenario.uncovered`
  does the same for a scenario.
- Red's guards now look for an attacker that red can't see (D-27.6), in
  `src/game/enemy/guards.ts`, because they would otherwise ignore it.
