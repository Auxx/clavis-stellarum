# Clavis Stellarum

A real-time strategy game for desktop and mobile browsers. The design and
requirements are in [docs](docs/), and the architecture starts at
[docs/architecture/overview.md](docs/architecture/overview.md).

## Getting started

You need Node.js 26.15.1 (see `mise.toml` or `.nvmrc`).

```sh
npm ci
npm start          # development server on http://localhost:4200
```

To try the game on a phone on the same network, run `npm start -- --host 0.0.0.0`
and open the computer's address on port 4200.

## Commands

| Command                | What it does                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| `npm start`            | Development server                                               |
| `npm run build`        | Production build in `dist/clavis-stellarum/browser`              |
| `npm test`             | All unit tests: Angular, game logic, service worker, agent tools |
| `npm run test:ui`      | Angular component tests in watch mode                            |
| `npm run test:game`    | Game logic tests in watch mode, in Node without a browser        |
| `npm run test:build`   | Tests of the service worker and its build script, once           |
| `npm run test:tools`   | Tests of the agents' command-line tools, once                    |
| `npm run bench`        | Game logic benchmarks                                            |
| `npm run e2e`          | Playwright tests (Chromium locally; Firefox and WebKit on CI)    |
| `npm run lint`         | ESLint, plus type checks of the game logic and end-to-end tests  |
| `npm run format`       | Format with Prettier                                             |
| `npm run format:check` | Check formatting                                                 |

Before the first `npm run e2e`, install the browser with
`npx playwright install chromium`.

## Project layout

- `src/game/` holds the game logic: plain TypeScript with no Angular and no DOM
  (A-1.3). Its tests and benchmarks run in Node.
- `src/app/` holds the Angular interface.
- `src/service-worker/` holds the service worker, which keeps the game for playing
  offline (A-1.8). `tools/build/` adds it to a build.
- `e2e/` holds the Playwright tests.
- `tools/ai-tools/` holds command-line tools for AI agents.
- `prototypes/` holds reference pages, not production code.

## Dependencies

Every version in `package.json` is exact, and `.npmrc` keeps new ones that way.
CI checks `package-lock.json` for known vulnerabilities with Trivy. To run the
same check locally with Docker:

```sh
docker run --rm -v "$PWD/package-lock.json:/src/package-lock.json:ro" \
  aquasec/trivy:0.77.0 fs --scanners vuln --severity HIGH,CRITICAL \
  --ignore-unfixed --exit-code 1 /src/package-lock.json
```

In Git Bash on Windows, put `MSYS_NO_PATHCONV=1` in front of the command.

## Continuous integration

CI skips linting, tests and the build when a pull request changes only
documentation, or when the same code has already passed them, as after merging a
tested pull request. The formatting, tools and vulnerability checks always run.

To run everything anyway, for example to look for flaky tests:

- **For a pull request:** open its CI run on GitHub and choose "Re-run all jobs".
- **For a branch:** on the Actions tab, choose "CI", then "Run workflow". This
  tests the branch as it is, while a pull request is tested merged with
  `master`, so use "Re-run all jobs" to recheck a pull request.

If a forced run fails or is cancelled, the earlier pass no longer counts, and the
tests run every time until they pass again. "Re-run failed jobs" repeats only
what failed.

The WebKit tests run on `devbox`, a self-hosted runner that does one job at a
time. While it is off, that job waits for it. To run it on GitHub's machines
instead, add a repository variable named `CI_RUNNER` with the value
`ubuntu-latest` (Settings, "Secrets and variables", "Actions", "Variables"), and
delete it to go back. A job that is already waiting must be cancelled and run
again.

The runner needs only Git and Podman. Its user must be allowed to keep running
without being logged in: `sudo loginctl enable-linger github-runner`.

Pull requests from forks never use `devbox` with the workflow as it is, but a
pull request can change the workflow. Read its changes before approving its run.

## Deployment

Netlify builds and hosts the app using `netlify.toml`, with a preview link for
every pull request into `master`. One into another branch gets none.
