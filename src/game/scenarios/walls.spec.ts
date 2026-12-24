import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { checkWalls } from '../buildings/walls';
import type { Faction } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { LINE, ROCK, WALLS } from './walls';

const start = () => createMission({ scenario: WALLS, seed: 1 });

/** The shape of each wall of a faction at the start, by what stands beside it: 1 top, 2 right, 4 bottom, 8 left. */
function shapesOf(state: MissionState, faction: Faction): number[] {
  const has = (x: number, y: number) =>
    state.buildings.some(
      (b) => b.type === 'wall' && b.faction === faction && b.x === x && b.y === y,
    );
  return state.buildings
    .filter((b) => b.type === 'wall' && b.faction === faction)
    .map(
      ({ x, y }) =>
        (has(x, y - 1) ? 1 : 0) |
        (has(x + 1, y) ? 2 : 0) |
        (has(x, y + 1) ? 4 : 0) |
        (has(x - 1, y) ? 8 : 0),
    );
}

describe('the walls scenario', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[WALLS.name]).toBe(WALLS);
    expect(WALLS.name).toBe('walls');
  });

  it('is narrow enough for a phone, and uncovered', () => {
    const state = start();
    expect(state.map.width).toBeLessThanOrEqual(20);
    expect(WALLS.uncovered).toBe(true);
  });

  it.each(['blue', 'red'] as const)('shows all 16 shapes of wall in %s, finished', (faction) => {
    const state = start();
    const shapes = shapesOf(state, faction);
    // The middle of each block has its shape, and a wall that is beside a middle has only the
    // side that joins it, so those are counted as well.
    const counts = Array.from(
      { length: 16 },
      (_, shape) => shapes.filter((one) => one === shape).length,
    );
    expect(counts).toEqual(Array.from({ length: 16 }, (_, shape) => 1 + endsOf(shape)));
    expect(counts.every((count) => count > 0)).toBe(true);
    for (const wall of state.buildings.filter((b) => b.type === 'wall' && b.faction === faction)) {
      expect(wall.finished).toBe(true);
      expect(isBlocked(state.blocked, wall.x, wall.y)).toBe(true);
    }
  });

  it('has a rock that a line can go across (AC-BLD-006.2)', () => {
    const { x, y } = ROCK;
    const { place } = checkWalls(start(), 'blue', { x: x - 2, y }, { x: x + 2, y });
    expect(place.tiles).toHaveLength(4);
    expect(place.blocked).toEqual([ROCK]);
  });

  it('has the camp centres of both factions, finished, and nothing else', () => {
    const state = start();
    const others = state.buildings.filter(({ type }) => type !== 'wall');
    expect(others.map(({ type, faction, finished }) => [type, faction, finished])).toEqual([
      ['campCentre', 'blue', true],
      ['campCentre', 'red', true],
    ]);
    expect(state.units).toEqual([]);
  });

  it('sends one line of six walls at the start, and nothing after', () => {
    const state = start();
    const first = WALLS.script?.(state) ?? [];
    expect(first).toEqual([{ type: 'constructWalls', faction: 'blue', ...LINE }]);
    expect(Math.abs(LINE.to.x - LINE.from.x) + 1).toBe(6);
    tick(state, first);
    expect(WALLS.script?.(state)).toEqual([]);
  });

  it('has the line rise one wall after another from its first end (AC-BLD-006.3)', () => {
    const state = start();
    const before = state.buildings.length;
    tick(state, WALLS.script?.(state) ?? []);
    const line = state.buildings.slice(before);
    expect(line.map(({ x, y }) => [x, y])).toEqual([4, 5, 6, 7, 8, 9].map((x) => [x, 8]));
    const rise = secondsToTicks(VALUES.buildings.wall.buildTime);
    for (let i = 0; i < 6 * rise; i++) tick(state);
    expect(line.every(({ finished }) => finished)).toBe(true);
  });
});

/** How many walls beside the middle of a block have the shape, which is only so for one side. */
function endsOf(shape: number): number {
  const opposite = { 1: 4, 2: 8, 4: 1, 8: 2 }[shape as 1 | 2 | 4 | 8];
  if (opposite === undefined) return 0;
  return Array.from({ length: 16 }, (_, other) => other).filter((other) => (other & opposite) !== 0)
    .length;
}
