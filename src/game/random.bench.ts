import { test } from 'vitest';
import * as random from './random';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createRandom, nextFloat } = random;

test('random numbers', async ({ bench }) => {
  const state = createRandom(1);
  await bench('nextFloat', () => {
    nextFloat(state);
  }).run();
});
