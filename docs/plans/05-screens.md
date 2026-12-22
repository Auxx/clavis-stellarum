# Plan #5: Start screen and mission screen

| Step | Depends on | Implementer | Covers                                                       |
| ---- | ---------- | ----------- | ------------------------------------------------------------ |
| 1    | -          | Sonnet      | REQ-APP-001, AC-APP-002.1, AC-APP-003.1, 003.2, 003.4, 003.5 |

The game opens on a start screen with one button. The button opens the mission
screen: a canvas that fills the window, with a layer for the interface on top.

## Out of scope

- Drawing anything on the canvas (#7).
- Measuring how fast the mission starts (AC-APP-002.2). That is done in #22.

## Files

- `src/app/app.ts`, `src/app/app.html` - switches between screens
- `src/app/screens/start-screen.ts` (with template and styles)
- `src/app/screens/mission-screen.ts` (with template and styles)
- `src/index.html`, `src/styles.css`
- `e2e/start.spec.ts`, `e2e/mission-screen.spec.ts`, `e2e/helpers.ts`

## Tasks

- [x] **1. Start screen.** Component test: the start screen shows the game's name
      and one button, and pressing it emits an event. Implement it, using the
      Saira font from `@fontsource/saira` (A-1.19).
- [x] **2. Switching screens.** Component test: `App` shows the start screen
      first and the mission screen after the button is pressed. Implement it
      with a signal in `App`, with no router. _(My call: a router adds nothing
      for two screens.)_
- [x] **3. Full-screen canvas.** e2e test, on desktop and phone: after pressing
      start, a canvas fills the viewport, and after the window is resized or
      rotated it still fills it and is the same element (AC-APP-003.1).
      Implement the mission screen with a canvas and an interface layer above
      it. The layer lets pointer events through except on its buttons.
- [x] **4. No page movement.** e2e test: the page can't scroll, and a wheel or
      pinch on the canvas doesn't zoom the page (AC-APP-003.5). Implement the
      viewport meta tag, `touch-action: none`, `overscroll-behavior: none` and
      a page that never grows past the viewport.
- [x] **5. Small screens and safe areas.** e2e test at 360 × 640 CSS pixels, in
      portrait and landscape: the start button is fully visible and at least 44
      × 44 (AC-APP-003.2, 003.4). Set `viewport-fit=cover` and expose the safe
      area insets as CSS variables for the interface layer.
- [x] **6.** Update the existing e2e tests in `e2e/start.spec.ts`, which look for
      the old heading.
