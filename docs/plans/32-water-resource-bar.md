# Plan #32: Water pumps and the resource bar

| Step | Depends on | Implementer | Covers                                  |
| ---- | ---------- | ----------- | --------------------------------------- |
| 4    | #18 #28    | Sonnet      | REQ-ECO-003, AC-ECO-004.1, AC-APP-003.3 |

Water pumps produce water, and a bar shows the player's substrate, water and
fuel at all times.

## Files

- `src/game/economy/water.ts`
- `src/app/hud/resource-bar.ts` (with template and styles)
- tests next to each file

## Tasks

- [ ] **1. Pumping.** Test that a finished pump adds water at the rate in
      `VALUES`, scaled by the fuel efficiency, for as long as the mission runs
      (AC-ECO-003.1, AC-ECO-004.3). Implement it, keeping fractions of water
      between ticks so none is lost.
- [ ] **2. Lost pump.** Test that a destroyed pump stops adding water, and that
      either faction can then build a pump on the same deposit (AC-ECO-003.2).
- [ ] **3. Resource bar.** Component test: the bar shows substrate, water, and fuel
      as production against need, and warns when need is higher (AC-APP-003.3,
      AC-ECO-004.1). Implement it from the HUD state.
- [ ] **4. Fits everywhere.** e2e test at 360 × 640 in portrait and landscape:
      the bar is visible, inside the safe area, and doesn't cover the action
      bar.
