import { describe, expect, it } from 'vitest';
import { createRandom } from '../random';
import { neighbours, shuffled } from './board';

describe('neighbours', () => {
  // A board 4 wide and 3 high, numbered row by row.
  it('gives the cells to the four sides', () => {
    expect(neighbours(4, 3, 5, false)).toEqual([1, 4, 6, 9]);
  });

  it('gives the diagonal ones too when asked', () => {
    expect(neighbours(4, 3, 5, true)).toEqual([0, 1, 2, 4, 6, 8, 9, 10]);
  });

  it("doesn't wrap round the edges", () => {
    expect(neighbours(4, 3, 3, true)).toEqual([2, 6, 7]);
    expect(neighbours(4, 3, 8, false)).toEqual([4, 9]);
  });
});

describe('shuffled', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];

  it('has the same items, and leaves the list it is given alone', () => {
    const result = shuffled(createRandom(1), items);
    expect([...result].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(result).not.toEqual(items);
  });

  it('depends on the chance it is given alone', () => {
    expect(shuffled(createRandom(1), items)).toEqual(shuffled(createRandom(1), items));
    expect(shuffled(createRandom(2), items)).not.toEqual(shuffled(createRandom(1), items));
  });
});
