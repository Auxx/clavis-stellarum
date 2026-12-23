# Plan #41: Build menu on the camp centre

| Step | Depends on | Implementer | Covers                                   |
| ---- | ---------- | ----------- | ---------------------------------------- |
| 4    | #9 #29 #31 | Sonnet      | AC-BLD-002.1, AC-ECO-001.3, AC-APP-004.3 |

Selecting a camp centre shows what it can construct, in the same way as selecting
a barracks shows what it can make. The separate build button goes away, and the
debug overlay moves to the upper right corner it leaves free (D-22.1).

## Out of scope

- The rules for constructing (#28) and how a building is placed (#29).
- Selecting the camp centre for the player, after deploying or with the camp
  button. The player taps it, as any other building.
- Moving the flare warning or the alerts.

## Files

- `src/app/hud/construction-menu.ts`
- `src/app/hud/production-panel.ts` - only to share its look with the menu
- `src/app/hud/hud-state.ts`
- `src/app/hud/debug-overlay.ts`
- `src/app/hud/alerts.ts` - only the comment that places it opposite the overlay
- `src/app/screens/mission-screen.ts`
- tests next to each file, and `e2e/construction.spec.ts`,
  `e2e/production.spec.ts`, `e2e/resource-bar.spec.ts` and
  `e2e/mission-screen.spec.ts`
- `docs/architecture/decisions.md`

## Tasks

- [ ] **1. Which camp centre.** Test that the HUD snapshot says whether the menu
      shows: only when a single finished camp centre of the player's is selected.
      Not for one that is still rising, which keeps showing its progress (#29), one
      of red's, one that has been destroyed, or any other building. Implement it
      next to `productionOf`.
- [ ] **2. Menu.** Component test: with a camp centre selected, the panel is
      headed "Camp centre" and lists every building with its cost, and what is
      needed first or missing (AC-BLD-002.1, AC-ECO-001.3), without another press.
      Without one there is no list and no build button. Implement it in the
      production panel's place, the upper left corner, and with its look. Move the
      styles both use to one place instead of copying them. Remove the build
      button, the `open` state and the `opened` output.
- [ ] **3. Around placing.** Test on the mission screen that choosing a building
      hides the menu, and that it is back after the building is confirmed or
      cancelled, because the camp centre stays selected. Test that Escape first
      cancels placing, and pressed again clears the selection and so closes the
      menu. Test that the menu goes when the camp centre is destroyed. Show the
      name of the building being placed, and why a place is refused, in the upper
      left corner, where the menu was. Keep the keyboard focus in the interface: on
      the cancel button while placing, and back in the menu after it.
- [ ] **4. Room for the alerts.** Test that the alerts get narrower on a narrow
      screen while the menu shows, as they do beside the production panel
      (`beside-panel`).
- [ ] **5. Debug overlay.** Move the overlay to the upper right corner, below the
      resource bar and inside the safe area. e2e test with `?debug`: it overlaps
      neither the construction menu nor the production panel, at 412 and 360 CSS
      pixels wide and on desktop. It is about 170 pixels wide with its margins. The
      panels leave about 177 at 412, but only 155 at 360, so make it narrower there.
      If #39 is done first and its pause button is in that corner, the overlay goes
      below the button.
- [ ] **6. e2e.** Change the existing tests to select the camp centre instead of
      pressing the build button. On the phone: deploy, wait for the camp centre to
      rise, tap it, place a fuel plant and see the menu again. Check by eye on a
      phone in both orientations that the whole list can be reached.
- [ ] **7. Documentation.** Take the note about this plan out of D-22.1, and bring
      D-22.5 in line with task 3.

## Notes

- The menu is the player's, not that of one camp. With several camp centres, a
  building still belongs to the nearest one (D-19.1), whichever was selected.
  _(My call.)_
- `PlacementMode` doesn't change the selection, so the camp centre stays selected
  while placing.
- #36 and #39 also change `mission-screen.ts`. Merge `master` before the review.
