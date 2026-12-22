# Architecture overview

> Status: **Draft**

This is the entry point to the product's architecture. It builds on
the [requirements](../requirements/),
the [architecture decisions](decisions.md) (D-x.y) and the
[non-functional requirements](non-functional.md) (NF-x.y).

Rules are numbered **A-x.y**; each file owns one number range. Rules marked _(My
call.)_ were decided while writing and not explicitly confirmed; they can be
revisited cheaply.

## Documents

<!-- One row per architecture document. Add a row with the next range when a
new document is split out of this one. -->

| File                       | Range | Covers                                                 |
|----------------------------|-------|--------------------------------------------------------|
| [overview.md](overview.md) | A-1   | Context, technology stack, runtime view, configuration |

## A-1 Context, technology stack and runtime view

No game code exists yet. Apart from Angular and TypeScript, everything here is a
proposal to test with the first playable slice (D-11.1).

### Context

- **A-1.1** The game is a static web app that runs entirely in the browser, with
  no backend (D-1.5).

### Technology stack

- **A-1.2** The app is written in TypeScript with Angular (D-10.1).
- **A-1.3** Game logic is plain TypeScript with no Angular imports, so it can be
  tested and run on its own. _(My call.)_
- **A-1.4** Rendering uses Canvas 2D behind a small `Renderer` interface. PixiJS
  is the fallback if that is too slow. _(My call.)_
- **A-1.5** Menus, the hub and the in-mission interface are Angular components,
  placed over the canvas during missions. _(My call.)_
- **A-1.6** Input uses Pointer Events, for both mouse and touch. _(My call.)_
- **A-1.7** Saves use IndexedDB (NF-3). _(My call.)_
- **A-1.8** Offline use relies on the Angular service worker, `@angular/pwa`.
  _(My call.)_
- **A-1.9** Pathfinding uses A\* on the tile grid, and flow fields for large
  groups. _(My call.)_

### Runtime view

- **A-1.10** Game logic runs on a fixed tick, for example 20 per second. The
  renderer interpolates between ticks. _(My call.)_
- **A-1.11** The interface over the canvas updates a few times per second, not
  every frame. _(My call.)_
- **A-1.12** Sprites are pre-rendered at the current zoom level and reused.
  Terrain is drawn once and cached. _(My call.)_
- **A-1.13** The whole state of a mission is plain data, separate from drawing
  and input, so that saving can be added later without rewriting the game logic.
  _(My call.)_
- **A-1.14** Random numbers in the game logic come from one seeded generator, so
  a mission can be repeated exactly in a test. _(My call.)_
- **A-1.15** Game logic has automated tests that run without a browser. _(My
  call.)_
