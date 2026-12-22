import { describe, expect, it } from 'vitest';
import { createRandom, nextFloat, nextInt, nextUint32 } from './random';

describe('random', () => {
  it('produces the reference sfc32 sequence', () => {
    const state = createRandom(42);
    const values = Array.from({ length: 5 }, () => nextUint32(state));
    expect(values).toEqual([2919031385, 599058421, 482214252, 945587378, 1036874020]);
  });

  it('repeats the same sequence for the same seed', () => {
    const first = createRandom(7);
    const second = createRandom(7);
    for (let i = 0; i < 100; i++) {
      expect(nextUint32(first)).toBe(nextUint32(second));
    }
  });

  it('gives different sequences for different seeds', () => {
    expect(nextUint32(createRandom(1))).not.toBe(nextUint32(createRandom(2)));
  });

  it('continues identically from a copied state', () => {
    const state = createRandom(3);
    nextUint32(state);
    const copy = { ...state };
    expect(nextUint32(copy)).toBe(nextUint32(state));
  });

  it('keeps floats in [0, 1)', () => {
    const state = createRandom(4);
    for (let i = 0; i < 10_000; i++) {
      const value = nextFloat(state);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('keeps integers in [0, max) and reaches both ends', () => {
    const state = createRandom(5);
    const seen = new Set<number>();
    for (let i = 0; i < 1_000; i++) {
      seen.add(nextInt(state, 6));
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('rejects a max that is not a positive integer', () => {
    const state = createRandom(6);
    expect(() => nextInt(state, 0)).toThrow(RangeError);
    expect(() => nextInt(state, 2.5)).toThrow(RangeError);
  });
});
