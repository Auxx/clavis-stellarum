import { defineConfig } from 'vitest/config';

// Game logic runs in Node, without a browser or Angular (A-1.3, A-1.15).
// UI component tests run through `ng test` instead.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/game/**/*.spec.ts'],
    benchmark: {
      include: ['src/game/**/*.bench.ts'],
    },
  },
});
