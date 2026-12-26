import { defineConfig } from 'vitest/config';
import { LOCAL_WORKERS } from './vitest.workers.mjs';

// Game logic runs in Node, without a browser or Angular (A-1.3, A-1.15).
// UI component tests run through `ng test` instead.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/game/**/*.spec.ts'],
    // Some specs play whole missions, which takes several seconds on a slow computer such as CI.
    testTimeout: 30_000,
    ...LOCAL_WORKERS,
    benchmark: {
      include: ['src/game/**/*.bench.ts'],
    },
  },
});
