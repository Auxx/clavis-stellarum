/**
 * What the puzzles of the mini games share. A board is a rectangle of cells, numbered row by row
 * from the top left.
 */
import { nextInt, type RandomState } from '../random';

/** The cells next to a cell, in the order of their numbers, with or without the diagonal ones. */
export function neighbours(
  width: number,
  height: number,
  cell: number,
  diagonal: boolean,
): number[] {
  const x = cell % width;
  const y = Math.floor(cell / width);
  const result: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || (!diagonal && dx && dy)) continue;
      const a = x + dx;
      const b = y + dy;
      if (a >= 0 && b >= 0 && a < width && b < height) result.push(b * width + a);
    }
  }
  return result;
}

/** The items in an order left to chance. */
export function shuffled<Item>(random: RandomState, items: readonly Item[]): Item[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = nextInt(random, i + 1);
    [result[i], result[j]] = [result[j] as Item, result[i] as Item];
  }
  return result;
}
