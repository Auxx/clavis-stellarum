/**
 * The supply hack (REQ-HUB-008, D-6.4): a board of hidden network nodes. From the start at the
 * bottom the player opens one node after another to reach the supply store at the top. An open
 * node shows how many of the nodes that touch it hold a trap, and a trap that is hit too often
 * loses. Every puzzle can be solved from those numbers, without a guess.
 *
 * A puzzle is plain data, and the moves change it.
 */
import { createRandom, nextInt, type RandomState } from '../random';
import { VALUES } from '../values';
import { neighbours, shuffled } from './board';

/** The size of a puzzle. `deductions` is the fewest that it takes to solve. */
export interface SupplyHackSize {
  readonly width: number;
  readonly height: number;
  readonly traps: number;
  readonly deductions: number;
}

export interface SupplyHack {
  readonly width: number;
  readonly height: number;
  /** A node in the bottom row, with no trap on it or next to it. */
  readonly start: number;
  /** The supply store, in the top row. */
  readonly goal: number;
  /** One of each of these for each node. */
  readonly traps: boolean[];
  readonly open: boolean[];
  /** By the player, as a trap. */
  readonly marked: boolean[];
  /** The traps that the player has run into. */
  readonly hit: boolean[];
  outcome: 'playing' | 'won' | 'lost';
}

/** The nodes that touch a node, diagonals included, which its number is about. */
const touching = (hack: SupplyHack, node: number) =>
  neighbours(hack.width, hack.height, node, true);

/** How many traps touch a node: the number that it shows once it is open. */
export function trapsAround(hack: SupplyHack, node: number): number {
  return touching(hack, node).filter((other) => hack.traps[other]).length;
}

/** How many traps the player has hit. */
export function trapsHit(hack: SupplyHack): number {
  return hack.hit.filter(Boolean).length;
}

/**
 * Whether a node is next to the path: hidden, and to a side of an open one. A trap that was hit
 * is not, as it can't be opened again.
 */
export function isInReach(hack: SupplyHack, node: number): boolean {
  // Only a node on the board has `false` here, so this also turns down a number that is off it.
  return (
    hack.open[node] === false &&
    !hack.hit[node] &&
    neighbours(hack.width, hack.height, node, false).some((other) => hack.open[other])
  );
}

/** Opens a safe node. A node with no traps around it opens the ones that touch it too. */
function reveal(hack: SupplyHack, node: number): void {
  const queue = [node];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (hack.open[next]) continue;
    hack.open[next] = true;
    hack.marked[next] = false;
    if (trapsAround(hack, next) === 0) queue.push(...touching(hack, next));
  }
}

/**
 * Opens a node in reach that isn't marked. `'trap'` is one that was hit, with the puzzle going
 * on, and `'lost'` the one that was too many.
 */
export function openNode(
  hack: SupplyHack,
  node: number,
): 'safe' | 'trap' | 'won' | 'lost' | 'notAllowed' {
  if (hack.outcome !== 'playing' || hack.marked[node] || !isInReach(hack, node)) {
    return 'notAllowed';
  }
  if (hack.traps[node]) {
    hack.hit[node] = true;
    if (trapsHit(hack) < VALUES.puzzles.supplyHack.trapsToLose) return 'trap';
    hack.outcome = 'lost';
    return 'lost';
  }
  reveal(hack, node);
  if (!hack.open[hack.goal]) return 'safe';
  hack.outcome = 'won';
  return 'won';
}

/** Marks a hidden node as a trap, so that it isn't opened by mistake, or takes the mark away. */
export function toggleMark(hack: SupplyHack, node: number): 'marked' | 'unmarked' | 'notAllowed' {
  const hidden = hack.open[node] === false && !hack.hit[node] && node !== hack.goal;
  if (hack.outcome !== 'playing' || !hidden) return 'notAllowed';
  hack.marked[node] = !hack.marked[node];
  return hack.marked[node] ? 'marked' : 'unmarked';
}

/** What one open node says: so many traps are among these nodes. */
interface Rule {
  traps: number;
  /** How many of the nodes have not been given a value in the search. */
  free: number;
  readonly nodes: readonly number[];
}

/** Whether no layout of traps that fits the numbers on show puts one on this node. */
function isProvablySafe(hack: SupplyHack, node: number): boolean {
  const rules: Rule[] = [];
  hack.open.forEach((open, at) => {
    if (!open) return;
    const nodes = touching(hack, at).filter((other) => !hack.open[other]);
    rules.push({ traps: trapsAround(hack, at), free: nodes.length, nodes });
  });
  const nodes = [...new Set(rules.flatMap((rule) => rule.nodes))].filter((other) => other !== node);
  const rulesOf = new Map<number, Rule[]>();
  for (const rule of rules) {
    for (const other of rule.nodes) {
      const list = rulesOf.get(other);
      if (list) list.push(rule);
      else rulesOf.set(other, [rule]);
    }
  }

  /** Gives a node a trap (1) or none (0), and says whether every rule can still be kept. */
  const put = (at: number, value: number): boolean => {
    let ok = true;
    for (const rule of rulesOf.get(at) ?? []) {
      rule.free--;
      rule.traps -= value;
      if (rule.traps < 0 || rule.traps > rule.free) ok = false;
    }
    return ok;
  };
  const undo = (at: number, value: number): void => {
    for (const rule of rulesOf.get(at) ?? []) {
      rule.free++;
      rule.traps += value;
    }
  };
  const fits = (index: number): boolean => {
    const at = nodes[index];
    if (at === undefined) return true;
    for (const value of [0, 1]) {
      const ok = put(at, value) && fits(index + 1);
      undo(at, value);
      if (ok) return true;
    }
    return false;
  };
  return !(put(node, 1) && fits(0));
}

/** Solves a new puzzle by deduction alone. Returns how many it took, or -1 if it takes a guess. */
function deductionsToSolve(hack: SupplyHack): number {
  const trial: SupplyHack = { ...hack, open: [...hack.open], marked: [...hack.marked] };
  let deductions = 0;
  while (!trial.open[trial.goal]) {
    const next = trial.open.findIndex(
      (_, node) => isInReach(trial, node) && isProvablySafe(trial, node),
    );
    if (next < 0) return -1;
    reveal(trial, next);
    deductions++;
  }
  return deductions;
}

/** Traps left to chance, away from the start and the store. */
function draw(random: RandomState, size: SupplyHackSize): SupplyHack {
  const { width, height } = size;
  const start = (height - 1) * width + nextInt(random, width);
  const goal = nextInt(random, width);
  const safe = new Set([start, goal, ...neighbours(width, height, start, true)]);
  const none = () => new Array<boolean>(width * height).fill(false);
  const traps = none();
  const spots = [...traps.keys()].filter((node) => !safe.has(node));
  for (const node of shuffled(random, spots).slice(0, size.traps)) traps[node] = true;
  const hack: SupplyHack = {
    width,
    height,
    start,
    goal,
    traps,
    open: none(),
    marked: none(),
    hit: none(),
    outcome: 'playing',
  };
  reveal(hack, start);
  return hack;
}

/** A new puzzle. The same seed makes the same one. */
export function createSupplyHack(
  seed: number,
  size: SupplyHackSize = VALUES.puzzles.supplyHack.sizes.small,
): SupplyHack {
  const random = createRandom(seed);
  for (;;) {
    const hack = draw(random, size);
    if (deductionsToSolve(hack) >= size.deductions) return hack;
  }
}
