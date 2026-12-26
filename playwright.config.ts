import { defineConfig, devices } from '@playwright/test';
import { otherChromium } from './tools/ai-tools/src/lib/chromium.mjs';

const ci = !!process.env['CI'];

// Performance checks run only when asked for, with `--grep @perf`, because timings are
// unreliable on a shared machine such as CI. They run one at a time, on an optimised
// build that has the development scenarios, and at a port of its own, so that they
// never measure a development server that is already running.
if (process.argv.some((argument) => argument.includes('@perf'))) {
  // The workers load this file again without the arguments, but with the environment.
  process.env['MEASURE'] = '1';
}
const measuring = !!process.env['MEASURE'];
const port = measuring ? 4201 : 4200;
const baseURL = `http://localhost:${port}`;

const OFFLINE = 'offline.spec.ts';

const executablePath = otherChromium();
const launch = executablePath ? { launchOptions: { executablePath } } : {};

// Locally only Chromium runs, to keep the loop fast. CI adds Firefox and
// WebKit (A-1.27).
const ciOnly = ci
  ? [
      { name: 'firefox', testIgnore: OFFLINE, use: { ...devices['Desktop Firefox'] } },
      { name: 'webkit', testIgnore: OFFLINE, use: { ...devices['Desktop Safari'] } },
    ]
  : [];

// The built game with its service worker, which the development server doesn't have. The tests
// start a server of their own (`e2e/site.ts`).
const offline = [
  { name: 'build', testMatch: 'build.setup.ts' },
  {
    name: 'offline',
    testMatch: OFFLINE,
    dependencies: ['build'],
    use: { ...devices['Desktop Chrome'], ...launch },
  },
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: !measuring,
  ...(measuring ? { workers: 1 } : { grepInvert: /@perf/ }),
  // Playwright would use only one of the two cores of a CI runner. Two tests at a time
  // finish sooner, but each takes longer, and the slowest on WebKit get close to the
  // default limit of 30 seconds.
  ...(ci && !measuring ? { workers: 2, timeout: 60_000 } : {}),
  // Playwright would start a browser for every two cores, which takes most of the memory of a
  // computer that is used for other things too, and makes slow tests run out of time.
  ...(!ci && !measuring ? { workers: 4 } : {}),
  forbidOnly: ci,
  retries: ci ? 2 : 0,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', testIgnore: OFFLINE, use: { ...devices['Desktop Chrome'], ...launch } },
    {
      name: 'mobile-chromium',
      testIgnore: OFFLINE,
      use: { ...devices['Pixel 10 Pro'], ...launch },
    },
    ...ciOnly,
    ...(measuring ? [] : offline),
  ],
  webServer: {
    command: measuring ? `npm start -- --configuration measure --port ${port}` : 'npm start',
    url: baseURL,
    reuseExistingServer: !ci,
    timeout: 120_000,
  },
});
