import { execSync } from 'node:child_process';
import { test } from '@playwright/test';

/** Builds the game as Netlify does, for `offline.spec.ts`. */
test('build the game', () => {
  test.setTimeout(180_000);
  execSync('npm run build', { stdio: 'pipe' });
});
