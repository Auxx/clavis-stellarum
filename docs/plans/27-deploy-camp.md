# Plan #27: Deploying the mobile camp

| Step | Depends on  | Implementer | Covers                                  |
| ---- | ----------- | ----------- | --------------------------------------- |
| 4    | #18 #25 #26 | Sonnet      | REQ-BLD-001, AC-BLD-002.8, AC-MAP-002.5 |

A selected mobile camp can be deployed into a camp centre where it fits. The
player sees the space it will take and the area where it allows construction
before confirming.

## Out of scope

- Constructing other buildings (#28, #29).

## Files

- `src/game/buildings/deploy.ts`
- `src/game/buildings/push-aside.ts` - moves units off tiles a building is about to take
- `src/game/commands.ts`
- `src/app/hud/deploy-preview.ts`
- `src/app/hud/hud-state.ts`
- `src/app/render/footprint-overlay.ts` - draws allowed and blocked tiles, reused in #29
- tests next to each file

## Tasks

- [ ] **1. Where it fits.** Test that `checkDeploy(state, unitId)` gives the 3 ×
      3 tiles centred on the mobile camp, and lists the ones in the way: rock,
      buildings, or off the map (AC-BLD-001.2). Units don't count as in the way.
      Implement it.
- [ ] **2. Deploying.** Test that the `deploy` command removes the mobile camp
      and places an unfinished camp centre, which finishes after the camp
      centre's build time (AC-BLD-001.3), and is refused where it doesn't fit.
      A player can own several camp centres (AC-BLD-001.4). Implement it.
- [ ] **3. Moving units aside.** Test that units standing on the new building's
      tiles are moved to the nearest free tiles, and are never trapped
      (AC-BLD-002.8). Implement `pushAside`, which #28 reuses.
- [ ] **4. Preview.** Component test: selecting a mobile camp shows a deploy
      button; pressing it shows the footprint, with blocked tiles marked, and
      the construction area 8 tiles round it (values.md), then confirm and
      cancel buttons (AC-BLD-001.1). Implement it.
- [ ] **5. Camera home.** Test that the camp button (#18) takes the camera to the
      player's first camp centre, and to the mobile camp only if there is none
      (AC-MAP-002.5). Extend `homeOf` in `src/app/hud/hud-state.ts`, which only
      knows the mobile camp so far, so the button does nothing once that has
      deployed.
- [ ] **6. Losing counts.** Leave a note for #40: a camp centre still rising
      counts as a camp centre (AC-MIS-003.2).
