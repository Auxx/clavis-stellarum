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
| -------------------------- | ----- | ------------------------------------------------------ |
| [overview.md](overview.md) | A-1   | Context, technology stack, runtime view, configuration |

## A-1 Context, technology stack and runtime view

No game code exists yet. The stack below is agreed, but each choice is still
tested by the first playable slice (D-11.1).

### Context

- **A-1.1** The game is a static web app that runs entirely in the browser, with
  no backend (D-1.5).

### Technology stack

- **A-1.2** The app is written in TypeScript with Angular (D-10.1). Angular runs
  without Zone.js and uses signals and standalone components. There is no
  separate state management library such as NgRx.
- **A-1.3** Game logic is plain TypeScript with no Angular imports, so it can be
  tested and run on its own. It lives in `src/game/`. An ESLint
  `no-restricted-imports` rule stops it importing Angular, and its own
  `tsconfig` leaves out the DOM types.
- **A-1.16** The TypeScript compiler runs in `strict` mode, with
  `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- **A-1.4** Rendering is our own Canvas 2D code behind a small `Renderer`
  interface. PixiJS is the fallback if that is too slow, so the interface hands
  over sprites as drawn canvases, which PixiJS can use as textures.
- **A-1.17** Game objects are plain arrays of plain objects. There is no entity
  component system library.
- **A-1.9** Pathfinding uses A\* on the tile grid. Shared flow fields for large groups
  were planned, but the measurements in NF-4.1 show no need for them. The pathfinding
  is our own code, as are the spatial grid for finding nearby units and the seeded
  random number generator (A-1.14), so that results are deterministic.
- **A-1.5** Menus, the hub and the in-mission interface are Angular components,
  placed over the canvas during missions.
- **A-1.18** Interface components are built on Angular CDK and Angular Aria,
  which provide accessible behaviour without a visual style. Angular Material is
  not used.
- **A-1.19** Fonts are served with the app, for example Saira from
  `@fontsource/saira`, never from a font CDN (AC-APP-001.2).
- **A-1.35** Text comes from Transloco, `@jsverse/transloco`, with a loader of our own that imports the
  files of a language from the build (D-38). Everything uses it through the `Texts` service, not
  through Transloco's pipe or directive.
- **A-1.36** Sound uses the Web Audio API, through the `Sounds` service, without a library (D-48). Some files are made with one, by the `sounds` tool (D-52.7). The build gives
  the files names that change with their content. They are fetched and decoded once, after the first screen shows. _(My
  call.)_
- **A-1.6** Input uses Pointer Events, for both mouse and touch, with our own
  gesture recognition for REQ-CTL-003.
- **A-1.20** Map data, and later imported saves, are checked with Zod when they
  are loaded.
- **A-1.21** Maps start as text grids stored in the code. The Tiled editor is
  the option if hand-made maps grow beyond that. _(My call.)_ A map also lists its
  rock overhangs and wrecks, each with a kind and a top-left tile. The grid shows
  their tiles too, `#` and `h`, and loading fails if the two disagree. _(The last
  sentence: my call.)_ Small things that lie about and old tyre marks are listed too
  (D-34.15). They aren't in the text grid. Units go round the tiles that a thing blocks, as they do
  round rock, but the terrain under it stays what it is. Loading fails if one of those tiles is
  rock, off the map or blocked by another thing.
  The character `t` is thicket, which blocks as rock does (AC-MAP-005.2). `f` is the fuel deposit, which only
  fuel rigs stand on (AC-BLD-010.2).
- **A-1.22** The debug overlay can tune weapon ranges while playing
  (AC-APP-006.7). It is our own Angular component, without a library such as
  Tweakpane. _(The last sentence: my call.)_
- **A-1.7** Saves use IndexedDB through the `idb` wrapper (NF-3), and are checked with Zod when they
  are loaded (D-36). _(My call.)_
- **A-1.8** Offline use relies on a small service worker of our own, written with the browser's own APIs. It doesn't use
  `@angular/service-worker` or `@angular/pwa` (D-51.6). It is in `src/service-worker/`, type-checked with the types of a
  worker. After each `npm run build`, `tools/build/service-worker.mjs` bundles it with esbuild, which Angular uses too, and
  writes the list of the build's files into it. The development server has none, and a
  development build doesn't ask for it.
  _(My call.)_

### Tooling

- **A-1.23** The package manager is npm. Every dependency in `package.json` has
  an exact version, with no `^` or `~` ranges, and `.npmrc` sets
  `save-exact=true`.
- **A-1.24** Trivy checks `package-lock.json` for known vulnerabilities in CI.
  The build fails on a high or critical vulnerability that has a fix.
- **A-1.25** ESLint, with angular-eslint and typescript-eslint, checks the code,
  and Prettier formats code and documentation.
- **A-1.26** Unit and component tests run on Vitest. Component tests run
  through `ng test`. Game logic tests run in Node with their own Vitest config,
  `vitest.game.config.mts`. Vitest's benchmarks measure the time of a game
  tick under the load in AC-APP-004.1, as an early warning before testing on a
  phone.
- **A-1.27** End-to-end tests run on Playwright. Locally they run on Chromium
  only, as a desktop and as an emulated phone, four tests at a time, because every
  browser takes memory. Unit tests run six files at a time there. CI also runs them on Firefox and
  WebKit, with a job for each Playwright project. WebKit, the slowest, runs on
  the self-hosted runner (A-1.28), four tests at a time. The others run on
  GitHub's machines, two at a time. A project of its own, `offline`, tests
  the built game with its service worker, in Chromium only, after the project `build` has built it. They don't play missions
  to their end (D-11.5). A new Playwright project must
  be added to them in `ci.yml`. The jobs run inside Playwright's own
  container image, which has the browsers and their system packages. Upgrading
  `@playwright/test` means updating the image's version and digest in
  `.github/actions/start-container/action.yml` too.
- **A-1.28** GitHub Actions runs formatting checks, linting, tests, the Trivy
  check and the build on every push to `master` and every pull request. Linting,
  tests and the build are skipped when a pull request changes only documentation,
  or when the same code has already passed them, in any branch. Everything except documentation (`docs/`, `prototypes/` and
  Markdown files) counts as code. A pass is remembered for 30 days. A forced run
  ignores earlier passes, and removes them if it fails (see "Continuous
  integration" in the [README](../../README.md)). Actions are pinned to commit
  SHAs, not tags. The WebKit tests run on a self-hosted runner, in a container
  started with Podman without root. Pull requests from forks use only GitHub's
  machines, because the repository is public.
- **A-1.29** The app is hosted on Netlify, which also gives each pull request a
  preview link to open on a phone. It does so only for pull requests into `master`, so one that
  builds on another pull request has `master` as its base too.
- **A-1.30** Performance is measured on a real Android phone through Chrome
  remote debugging. Nobody on the team has an Apple device, so iOS is not tested
  yet (NF-1.5).

### Runtime view

- **A-1.10** Game logic runs on a fixed tick, 20 per second. The renderer
  interpolates between ticks. One frame runs at most 5 ticks (250 ms of mission time). Time
  beyond that is dropped, so the mission slows down instead of trying to catch
  up, and game logic counts as behind real time (AC-APP-004.2) until a frame
  drops none. _(My call.)_
- **A-1.11** The interface over the canvas updates a few times per second, not
  every frame. _(My call.)_
- **A-1.12** Sprites are pre-rendered at the current zoom level (D-9.11) and reused.
  Terrain is drawn once per zoom level, in chunks of 16 × 16 tiles, and cached.
  Chunks that haven't been on screen for long can be dropped to save memory. The glow of a jungle
  pulses, so it is drawn over them in every frame (D-53.25). Tyre marks are kept in chunks of their own, of
  8 × 8 tiles, to which new marks are added. A chunk is drawn anew when marks in it have faded, at most
  4 times a second. _(My call.)_
- **A-1.13** The whole state of a mission is plain data, separate from drawing
  and input, so that saving can be added later without rewriting the game logic.
  _(My call.)_
- **A-1.14** Random numbers in the game logic come from one seeded generator, so
  a mission can be repeated exactly in a test. _(My call.)_
- **A-1.15** Game logic has automated tests that run without a browser. _(My
  call.)_
- **A-1.31** The interface never changes the mission state directly. It sends
  commands, which are plain data, and game logic applies them at the start of
  the next tick. This keeps missions deterministic, lets orders be given while
  paused, and lets a recorded list of commands replay a mission in a test. _(My
  call.)_
- **A-1.32** Game logic never reads the clock or `Math.random`. Time comes
  from the tick count, and chance from the seeded generator (A-1.14). ESLint
  enforces this in `src/game/`. _(My call.)_

- **A-1.34** Text for the player is in `src/i18n/`, and the app gets it through Transloco (D-38). Game
  logic passes on names, never text, and the app turns them into text when it draws them.

### Code layout

- **A-1.33** The code is split by what it may depend on. _(My call.)_

  | Folder                | Holds                                                                                                                 | May use                                          |
  | --------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
  | `src/game/`           | Mission state, rules, those of the campaign too, pathfinding, scenarios                                               | Nothing else                                     |
  | `src/i18n/`           | The text of each language, as JSON                                                                                    | Nothing else                                     |
  | `src/sounds/`         | The sound files, with their sources                                                                                   | Nothing else                                     |
  | `src/service-worker/` | The service worker, which keeps the game for playing offline                                                          | Nothing else                                     |
  | `src/app/i18n/`       | The `Texts` service and loading a language                                                                            | `src/i18n/`, `src/game/`                         |
  | `src/app/render/`     | The `Renderer`, sprites, terrain and the camera                                                                       | `src/game/`                                      |
  | `src/app/input/`      | Pointer, keyboard and gesture recognition                                                                             | `src/game/`, `src/app/render/`, `src/app/sound/` |
  | `src/app/hud/`        | Angular components over the canvas during a mission                                                                   | All of the above                                 |
  | `src/app/story/`      | Portraits, conversations and radio messages                                                                           | `src/game/`, `src/app/hud/`                      |
  | `src/app/campaign/`   | The way through the campaign, and saving it                                                                           | `src/game/`                                      |
  | `src/app/hub/`        | The view of the central city                                                                                          | `src/game/`, `src/app/render/`, `src/app/sound/` |
  | `src/app/minimap/`    | The minimap                                                                                                           | `src/game/`, `src/app/render/`, `src/app/input/` |
  | `src/app/sound/`      | The list of sounds, their volumes, playing them, and what a battle, a selection, buttons and notifications sound like | `src/sounds/`, `src/game/`, `src/app/render/`    |
  | `src/app/offline/`    | Registering the service worker, new versions, and installing the game                                                 | The messages in `src/service-worker/`            |
  | `src/app/screens/`    | The start, briefing, hub, mission and result screens                                                                  | All of the above                                 |

  Every folder in `src/app/` may also use `src/app/i18n/`.
