import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tools/ai-tools/src/**/*.spec.mjs'],
    // The specs start many git processes, which is slow on Windows.
    testTimeout: 30_000,
  },
});
