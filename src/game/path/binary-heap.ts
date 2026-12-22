/**
 * A min-heap of whole numbers, each with two keys: the lowest `key` comes out
 * first, then the lowest `tie`, then the lowest value. So the order never depends
 * on the order of pushing. The arrays are kept when it is cleared.
 */
export interface BinaryHeap {
  /** Entries in use. The arrays may be longer. */
  size: number;
  keys: number[];
  ties: number[];
  values: number[];
}

export function createHeap(): BinaryHeap {
  return { size: 0, keys: [], ties: [], values: [] };
}

export function clearHeap(heap: BinaryHeap): void {
  heap.size = 0;
}

export function pushHeap(heap: BinaryHeap, key: number, tie: number, value: number): void {
  // Move the hole at the end up until the new entry fits in it.
  let hole = heap.size++;
  while (hole > 0) {
    const parent = (hole - 1) >> 1;
    if (!comesBefore(heap, key, tie, value, parent)) break;
    move(heap, parent, hole);
    hole = parent;
  }
  heap.keys[hole] = key;
  heap.ties[hole] = tie;
  heap.values[hole] = value;
}

/** Takes out the first value, or `undefined` if the heap is empty. */
export function popHeap(heap: BinaryHeap): number | undefined {
  if (heap.size === 0) return undefined;
  const top = heap.values[0];
  const last = --heap.size;
  const key = heap.keys[last] as number;
  const tie = heap.ties[last] as number;
  const value = heap.values[last] as number;
  // Move the hole at the top down until the last entry fits in it.
  let hole = 0;
  for (let child = 1; child < last; child = 2 * hole + 1) {
    const right = child + 1;
    if (
      right < last &&
      comesBefore(
        heap,
        heap.keys[right] as number,
        heap.ties[right] as number,
        heap.values[right] as number,
        child,
      )
    ) {
      child = right;
    }
    if (comesBefore(heap, key, tie, value, child)) break;
    move(heap, child, hole);
    hole = child;
  }
  heap.keys[hole] = key;
  heap.ties[hole] = tie;
  heap.values[hole] = value;
  return top;
}

/** Whether an entry with these keys comes out before the one at `index`. */
function comesBefore(
  heap: BinaryHeap,
  key: number,
  tie: number,
  value: number,
  index: number,
): boolean {
  const otherKey = heap.keys[index] as number;
  if (key !== otherKey) return key < otherKey;
  const otherTie = heap.ties[index] as number;
  if (tie !== otherTie) return tie < otherTie;
  return value < (heap.values[index] as number);
}

function move(heap: BinaryHeap, from: number, to: number): void {
  heap.keys[to] = heap.keys[from] as number;
  heap.ties[to] = heap.ties[from] as number;
  heap.values[to] = heap.values[from] as number;
}
