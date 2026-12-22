# Plan #29: Construction menu and placement

| Step | Depends on | Implementer | Covers                            |
| ---- | ---------- | ----------- | --------------------------------- |
| 4    | #16 #28    | Sonnet      | AC-BLD-002.1, 002.4, AC-ECO-001.3 |

A menu lists the buildings, and a placing mode lets the player put one down
with a mouse or by touch.

## Out of scope

- The production panel (#31), which reuses the menu's components.

## Files

- `src/app/hud/construction-menu.ts` (with template and styles)
- `src/app/hud/cost-label.ts` - shows a cost and what is missing, reused in #31
- `src/app/input/placement-mode.ts`
- tests next to each file, and `e2e/construction.spec.ts`

## Tasks

- [ ] **1. Menu.** Component test: a build button opens a menu that lists every
      building with its cost, and says what is needed first for one that isn't
      available (AC-BLD-002.1), or which resource is missing (AC-ECO-001.3).
      Implement it.
- [ ] **2. Placing with a mouse.** Test, with intents, that choosing a building
      starts placing mode, the footprint follows the pointer with allowed and
      blocked tiles shown (AC-BLD-002.4), a left click on an allowed place sends
      `construct`, and a right click or Escape cancels. Implement
      `PlacementMode`, using the footprint overlay from #27.
- [ ] **3. Placing by touch.** Test that on touch the footprint appears in the
      middle of the screen, dragging it moves it instead of the map, and
      confirm and cancel buttons finish (AC-BLD-002.4). Implement it.
- [ ] **4. Rising building.** Component test: selecting an unfinished building
      shows its progress and a cancel button, which sends the cancel command. A
      camp centre that is still deploying shows its progress but no cancel
      button (AC-BLD-001.3).
- [ ] **5. e2e.** On the phone: deploy, open the menu, place a fuel plant and see
      it rise.
