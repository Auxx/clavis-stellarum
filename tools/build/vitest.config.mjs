import { defineConfig } from 'vitest/config';

// The service worker and the script that finishes it, both without a browser.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/service-worker/**/*.spec.ts', 'tools/build/**/*.spec.mjs'],
  },
});
