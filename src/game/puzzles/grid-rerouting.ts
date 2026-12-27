/**
 * Grid rerouting (REQ-HUB-008, D-6.4): a board of tiles with lines on them, and a flare on its
 * way. The player turns tiles to connect the reactor to every system before the time is up. Every
 * puzzle can be solved, and none of them is at the start.
 *
 * The lines of a tile are bits: up 1, right 2, down 4, left 8. A puzzle is plain data, and the
 * moves change it. It reads no clock: whoever shows it says how much time has passed.
 */
import { createRandom, nextFloat, nextInt, type RandomState } from '../random';
import { VALUES } from '../values';
import { neighbours, shuffled } from './board';

/** The size of a puzzle. `burnt` are the burnt-out tiles that can't turn, `time` is in seconds. */
export interface GridReroutingSize {
  readonly width: number;
  readonly height: number;
  readonly systems: number;
  readonly burnt: number;
  readonly time: number;
}

export interface GridRerouting {
  readonly width: number;
  readonly height: number;
  /** A tile. */
  readonly reactor: number;
  /** The tiles with the systems that need the reactor. */
  readonly systems: readonly number[];
  /** The burnt-out tiles. */
  readonly burnt: number[];
  /** The lines of each tile before it is turned, or 0 for an empty one. */
  readonly lines: number[];
  /**
   * The quarter turns clockwise of each tile. It only counts up, so that a screen can animate
   * every turn the same way round. With no turns at all, the puzzle is solved.
   */
  readonly turns: number[];
  /** In seconds. */
  readonly time: number;
  timeLeft: number;
  outcome: 'playing' | 'won' | 'lost';
}

/** The lines of a tile as it is turned now. */
export function linesOf(grid: GridRerouting, tile: number): number {
  let lines = grid.lines[tile] ?? 0;
  for (let turn = (grid.turns[tile] ?? 0) % 4; turn > 0; turn--) {
    lines = ((lines << 1) | (lines >> 3)) & 15;
  }
  return lines;
}

/** The tile next to a tile in the direction of a bit, counted from up, or -1 at the edge. */
function beside(width: number, height: number, tile: number, direction: number): number {
  const x = tile % width;
  const y = Math.floor(tile / width);
  if (direction === 0) return y > 0 ? tile - width : -1;
  if (direction === 1) return x < width - 1 ? tile + 1 : -1;
  if (direction === 2) return y < height - 1 ? tile + width : -1;
  return x > 0 ? tile - 1 : -1;
}

/** The direction back from the neighbour in a direction. */
const opposite = (direction: number) => (direction + 2) % 4;

/** For each tile, whether lines lead from it to the reactor. */
export function connectedTiles(grid: GridRerouting): boolean[] {
  const connected = new Array<boolean>(grid.lines.length).fill(false);
  connected[grid.reactor] = true;
  const queue = [grid.reactor];
  for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
    const lines = linesOf(grid, tile);
    for (let direction = 0; direction < 4; direction++) {
      if (!((lines >> direction) & 1)) continue;
      const next = beside(grid.width, grid.height, tile, direction);
      if (next < 0 || connected[next]) continue;
      if ((linesOf(grid, next) >> opposite(direction)) & 1) {
        connected[next] = true;
        queue.push(next);
      }
    }
  }
  return connected;
}

/** Whether a tile has lines that the player can turn: the reactor and the systems stay. */
export function canRotate(grid: GridRerouting, tile: number): boolean {
  return (
    (grid.lines[tile] ?? 0) !== 0 &&
    tile !== grid.reactor &&
    !grid.systems.includes(tile) &&
    !grid.burnt.includes(tile)
  );
}

/** Gives a tile a quarter turn clockwise. */
export function rotateTile(grid: GridRerouting, tile: number): 'rotated' | 'won' | 'notAllowed' {
  if (grid.outcome !== 'playing' || !canRotate(grid, tile)) return 'notAllowed';
  grid.turns[tile] = (grid.turns[tile] ?? 0) + 1;
  const connected = connectedTiles(grid);
  if (!grid.systems.every((system) => connected[system])) return 'rotated';
  grid.outcome = 'won';
  return 'won';
}

/** Lets time pass, and loses when none is left. */
export function passTime(grid: GridRerouting, seconds: number): 'running' | 'lost' | 'notAllowed' {
  // Written this way round to turn down NaN too.
  if (grid.outcome !== 'playing' || !(seconds >= 0)) return 'notAllowed';
  grid.timeLeft = Math.max(0, grid.timeLeft - seconds);
  if (grid.timeLeft > 0) return 'running';
  grid.outcome = 'lost';
  return 'lost';
}

/**
 * Grows a tree of ways from a tile over the whole board, and gives for each tile the one that it
 * was reached from, or -1 for the first.
 */
function growTree(random: RandomState, width: number, height: number, root: number): number[] {
  const from = new Array<number>(width * height).fill(-1);
  const seen = new Set([root]);
  const edge = [root];
  while (edge.length) {
    // Mostly on from the latest tile, which makes long ways, and otherwise from any, which
    // makes branches.
    const at = nextFloat(random) < 0.6 ? edge.length - 1 : nextInt(random, edge.length);
    const tile = edge[at] as number;
    const free = neighbours(width, height, tile, false).filter((other) => !seen.has(other));
    if (!free.length) {
      edge.splice(at, 1);
      continue;
    }
    const next = free[nextInt(random, free.length)] as number;
    from[next] = tile;
    seen.add(next);
    edge.push(next);
  }
  return from;
}

/**
 * A board drawn by chance that is solved with no turns, then turned about. Gives nothing where
 * the tree has no room for what the size asks for, or where a system is connected from the start.
 */
function draw(random: RandomState, size: GridReroutingSize): GridRerouting | null {
  const { width, height, time } = size;
  const { shortestWay, fewestToTurn } = VALUES.puzzles.gridRerouting;
  const tiles = width * height;
  const reactor = Math.floor(height / 2) * width + nextInt(random, width);
  const from = growTree(random, width, height, reactor);
  const lengthOfWay = (tile: number) => {
    let length = 0;
    for (let at = tile; at !== reactor; at = from[at] as number) length++;
    return length;
  };

  // The systems are at ends of the tree, not too near the reactor.
  const inner = new Set(from);
  const ends = [...from.keys()].filter(
    (tile) => !inner.has(tile) && lengthOfWay(tile) >= shortestWay,
  );
  const systems = shuffled(random, ends).slice(0, size.systems);
  if (systems.length < size.systems) return null;

  // Only the ways that lead to a system get lines.
  const lines = new Array<number>(tiles).fill(0);
  for (const system of systems) {
    for (let tile = system; tile !== reactor; tile = from[tile] as number) {
      const before = from[tile] as number;
      for (let direction = 0; direction < 4; direction++) {
        if (beside(width, height, tile, direction) !== before) continue;
        lines[tile] = (lines[tile] as number) | (1 << direction);
        lines[before] = (lines[before] as number) | (1 << opposite(direction));
      }
    }
  }

  const fixed = new Set([reactor, ...systems]);
  const onTheWay = [...lines.keys()].filter((tile) => lines[tile] && !fixed.has(tile));
  // Enough has to be left to turn.
  if (onTheWay.length < size.burnt + fewestToTurn) return null;
  const burnt = shuffled(random, onTheWay).slice(0, size.burnt);
  for (const tile of burnt) fixed.add(tile);

  // Most of the other tiles get a straight line or a bend that leads nowhere.
  lines.forEach((own, tile) => {
    if (!own && nextFloat(random) < 0.7) lines[tile] = nextFloat(random) < 0.5 ? 5 : 3;
  });
  const turns = lines.map((own, tile) => (!own || fixed.has(tile) ? 0 : nextInt(random, 4)));

  const grid: GridRerouting = {
    width,
    height,
    reactor,
    systems,
    burnt,
    lines,
    turns,
    time,
    timeLeft: time,
    outcome: 'playing',
  };
  const connected = connectedTiles(grid);
  return systems.some((system) => connected[system]) ? null : grid;
}

/** A new puzzle. The same seed makes the same one. */
export function createGridRerouting(
  seed: number,
  size: GridReroutingSize = VALUES.puzzles.gridRerouting.sizes.small,
): GridRerouting {
  const random = createRandom(seed);
  for (;;) {
    const grid = draw(random, size);
    if (grid) return grid;
  }
}
