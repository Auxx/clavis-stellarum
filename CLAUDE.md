## Always-relevant context

@docs/product/glossary.md

## Keeping documentation in sync

Design is discussed in a separate Claude project, which pushes documentation
changes straight to `master`. The documentation in this repository is how that
project and Claude Code communicate, so both sides must keep it up to date.

Before starting any new work:

1. Run `git fetch origin`, then check for documentation changes with
   `git log --stat HEAD..origin/master -- CLAUDE.md docs prototypes`.
2. If there are any, read them with
   `git diff HEAD...origin/master -- CLAUDE.md docs prototypes`, bring them into
   the current branch, and briefly tell the user what changed.
3. If uncommitted work or a conflict is in the way, ask the user what to do.
   Never discard work to get up to date.
4. If a change affects work already done, tell the user before continuing.

When work changes or answers something in the documentation:

- Update the documentation in the same commit as the code, and get it to
  `master` as soon as the user agrees. The design project only sees `master`.
- Don't edit `docs/product/game-design.md` or `docs/product/campaigns/`. They
  are copies of the design document and will be overwritten. Record a design
  change in `docs/architecture/decisions.md`, and a design question in
  `docs/product/open-questions.md`. The design project will pick it up there.

## Picking a plan

When the user asks to implement the next plan, or asks what can be worked on,
use the `plans` tool from the `ai-tools` skill. Don't pick from an index alone,
because it doesn't show the plans other agents are working on.

- `node tools/ai-tools/src/bin/plans.mjs list` shows the plans in progress, ready
  and waiting.
- `node tools/ai-tools/src/bin/plans.mjs claim [0.4.0-01]` claims a plan and
  switches to its branch, `plan-0.4.0-01`. Do this before any other work on a
  plan, and push the work to that branch, in cloud sessions too.

Then follow "How a plan is done" in `docs/plans/README.md`.

## Commands

- `npm start` runs the development server. `npm run build` builds for production.
- `npm test` runs all unit tests. `npm run lint` runs ESLint and the type checks
  that keep `src/game/` free of Angular and the DOM. `npm run e2e` runs
  Playwright. `npm run format` formats with Prettier.
- Install dependencies with an exact version, such as `npm install zod@4.6.7`.
  `.npmrc` sets `save-exact`, but check `package.json` has no `^` or `~`.

- `node tools/ai-tools/src/bin/check.mjs run` runs lint, the formatting check and all unit tests, and prints only
  what failed. Prefer it to running them one by one.
- The `ai-tools` skill describes command-line tools in `tools/ai-tools`. Load it
  before writing any one-off script, and use it to add a tool when none fits.

## Text for the player

- Everything the player reads or a screen reader says goes in `src/i18n/en/`, in British English,
  never in the code (D-38). `interface.json` holds the interface, with keys nested by screen, such as
  `start.practice`. `story.json` holds the story, with keys such as `arrivalFee.radio.beaconReached.0`,
  which `src/game/story/dialogue.ts` makes from the mission, the part and the line's place. Debug tools and development scenarios are left out.
- Get it from the `Texts` service in `src/app/i18n/texts.ts`: `texts.text('start.practice')`,
  `texts.count(key, n)` for a text with `one` and `other` forms, where the text writes the number as
  `{{ count }}`, and `texts.number(n)`. Call them in the template or a `computed`, so that they follow
  the language.
- Write whole sentences with values in them, `Continue: {{ mission }}`, rather than joining pieces. Put
  no HTML in a text.
- `src/app/i18n/nothing-forgotten.spec.ts` shows every screen with its text marked. Add each new
  component or state with text to it.
- `src/game/` holds no text, only names that the app looks up. Component tests get the real English
  text without setting anything up.

## Knowledge base (read when relevant)

- Game design: `docs/product/game-design.md` - the full design. "Settled" is
  agreed; "Proposed" is not, so don't build on it without asking.
- Campaigns: `docs/product/campaigns/` - mission outlines, one file per faction.
- Dialogue: `docs/product/dialogue/` - every line people say, written in this
  repository. Change it there before changing it in the game.
- Open questions: `docs/product/open-questions.md` - what is not decided yet.
- Requirements: `docs/requirements/` - start with `README.md`, which says what
  is in and out of the version being built. Might have multiple files per area,
  IDs REQ-<AREA>-NNN, acceptance criteria AC-<AREA>-NNN.N. These are the source
  of truth for behaviour.
- Architecture decisions: `docs/architecture/decisions.md` - product and
  technical decisions not yet written up as requirements (IDs D-x.y).
- Non-functional requirements: `docs/architecture/non-functional.md` - scale,
  performance, storage, security and other quality attributes (IDs NF-x.y).
- Architecture: `docs/architecture/overview.md` - entry point to the
  architecture documents (IDs A-x.y, each document owns one range).
- Prototypes: `prototypes/` - the approved mini games and the art style
  reference. Not production code.
- Plans: `docs/plans/` - small implementation plans. Each version or milestone
  has an index, `<date>-<milestone>-index.md`, that shows which of its plans are
  done and how they depend on each other. A GitHub Action makes it from the plans, so set the status
  in the plan and leave the index alone. `README.md` says how files are named, who
  implements a plan and how it is reviewed.

Rules marked _(My call.)_ were decided without explicit confirmation and can be
revisited cheaply.
