import { describe, expect, it } from 'vitest';
import { createRandom, nextFloat } from '../random';
import { clearHeap, createHeap, popHeap, pushHeap } from './binary-heap';

describe('binary heap', () => {
  it('gives nothing when empty', () => {
    expect(popHeap(createHeap())).toBeUndefined();
  });

  it('gives the value with the lowest key first', () => {
    const heap = createHeap();
    pushHeap(heap, 3, 0, 30);
    pushHeap(heap, 1, 0, 10);
    pushHeap(heap, 2, 0, 20);
    expect([popHeap(heap), popHeap(heap), popHeap(heap), popHeap(heap)]).toEqual([
      10,
      20,
      30,
      undefined,
    ]);
  });

  it('breaks ties by the second key, then by the value', () => {
    const heap = createHeap();
    pushHeap(heap, 1, 2, 5);
    pushHeap(heap, 1, 1, 9);
    pushHeap(heap, 1, 2, 4);
    expect([popHeap(heap), popHeap(heap), popHeap(heap)]).toEqual([9, 4, 5]);
  });

  it('can be cleared and used again', () => {
    const heap = createHeap();
    pushHeap(heap, 1, 0, 1);
    pushHeap(heap, 2, 0, 2);
    clearHeap(heap);
    expect(popHeap(heap)).toBeUndefined();
    pushHeap(heap, 5, 0, 3);
    expect(popHeap(heap)).toBe(3);
    expect(popHeap(heap)).toBeUndefined();
  });

  it('stays in order through any mix of pushing and popping', () => {
    const random = createRandom(7);
    const roll = (below: number) => Math.floor(nextFloat(random) * below);
    const heap = createHeap();
    const held: [number, number, number][] = [];
    const takeLowest = () => {
      held.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
      return held.shift()?.[2];
    };
    for (let i = 0; i < 2000; i++) {
      if (nextFloat(random) < 0.6) {
        const entry: [number, number, number] = [roll(20), roll(5), roll(1000)];
        held.push(entry);
        pushHeap(heap, ...entry);
      } else {
        expect(popHeap(heap)).toBe(takeLowest());
      }
    }
    while (held.length > 0) expect(popHeap(heap)).toBe(takeLowest());
    expect(popHeap(heap)).toBeUndefined();
  });
});
