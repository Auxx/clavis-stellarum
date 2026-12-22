/**
 * The seeded random number generator for game logic (A-1.14).
 *
 * The generator is sfc32. Its state is plain data, so it can be saved with the
 * rest of a mission (A-1.13) and copied with `structuredClone`. Game logic never
 * uses `Math.random`.
 */
export interface RandomState {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** Creates a generator state from a 32-bit seed. */
export function createRandom(seed: number): RandomState {
  const state: RandomState = { a: 0x9e3779b9, b: 0x243f6a88, c: 0xb7e15162, d: seed >>> 0 };
  // The first outputs after seeding are poorly mixed, so throw them away.
  for (let i = 0; i < 15; i++) {
    nextUint32(state);
  }
  return state;
}

/** Returns the next integer in [0, 2^32) and advances the state. */
export function nextUint32(state: RandomState): number {
  const { a, b, c, d } = state;
  const t = (((a + b) | 0) + d + 1) | 0;
  state.a = b ^ (b >>> 9);
  state.b = (c + (c << 3)) | 0;
  state.c = (((c << 21) | (c >>> 11)) + t) | 0;
  state.d = (d + 1) | 0;
  return t >>> 0;
}

/** Returns the next number in [0, 1). */
export function nextFloat(state: RandomState): number {
  return nextUint32(state) / 0x1_0000_0000;
}

/** Returns the next integer in [0, max). `max` must be a positive integer. */
export function nextInt(state: RandomState, max: number): number {
  if (!Number.isInteger(max) || max <= 0) {
    throw new RangeError(`max must be a positive integer, got ${max}`);
  }
  return Math.floor(nextFloat(state) * max);
}
