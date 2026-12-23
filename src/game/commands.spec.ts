import { describe, expect, it } from 'vitest';
import type { Command } from './commands';
import { type MissionState, tick } from './mission';
import { type CommandAtTick, runTicks } from './testing/run-ticks';
import { missionOn, runUntilStill } from './testing/units';
import { createUnit, type Unit } from './units/unit';

function openGround(): MissionState {
  return missionOn(
    'B...........',
    '............',
    '............',
    '............',
    '............',
    '...........R',
  );
}

function setUp(): { state: MissionState; tank: Unit } {
  const state = openGround();
  return { state, tank: createUnit(state, 'mainTank', 'blue', 2.5, 2.5) };
}

const moveTo = (
  x: number,
  y: number,
  ...unitIds: number[]
): Extract<Command, { type: 'move' }> => ({
  type: 'move',
  faction: 'blue',
  unitIds,
  x,
  y,
});
const stop = (...unitIds: number[]): Command => ({ type: 'stop', faction: 'blue', unitIds });

describe('commands', () => {
  it('are applied at the start of the next tick, so the unit moves in that tick (A-1.31)', () => {
    const { state, tank } = setUp();
    tick(state, [moveTo(8.5, 2.5, tank.id)]);
    expect(tank.order).toEqual({ type: 'move', x: 8.5, y: 2.5 });
    expect(tank.x).toBeGreaterThan(2.5);
    // Where it was before the tick, so that its first step is blended too.
    expect(tank.prevX).toBe(2.5);
    runUntilStill(state, 400);
    expect(tank).toMatchObject({ x: 8.5, y: 2.5 });
  });

  it('are applied in the order they were sent, and a new order replaces the old one (AC-CTL-002.6)', () => {
    const { state, tank } = setUp();
    tick(state, [moveTo(8.5, 2.5, tank.id), moveTo(2.5, 4.5, tank.id)]);
    expect(tank.order).toEqual({ type: 'move', x: 2.5, y: 4.5 });
    tick(state, [moveTo(6.5, 4.5, tank.id)]);
    expect(tank.order).toEqual({ type: 'move', x: 6.5, y: 4.5 });
    tick(state, [stop(tank.id), moveTo(8.5, 2.5, tank.id)]);
    expect(tank.order).toEqual({ type: 'move', x: 8.5, y: 2.5 });
    tick(state, [moveTo(2.5, 4.5, tank.id), stop(tank.id)]);
    expect(tank.order).toBeNull();
  });

  it('stop makes a unit drop its order and stay where it is (AC-CTL-002.5)', () => {
    const { state, tank } = setUp();
    const other = createUnit(state, 'mainTank', 'blue', 2.5, 4.5);
    tick(state, [moveTo(8.5, 2.5, tank.id), moveTo(8.5, 4.5, other.id)]);
    runTicks(state, 20);
    const { x, y } = tank;
    tick(state, [stop(tank.id)]);
    runTicks(state, 100);
    expect(x).toBeGreaterThan(2.6);
    expect(tank).toMatchObject({ x, y, order: null, travel: null });
    expect(other.x).toBeGreaterThan(x + 1);
  });

  it('move a group to places next to each other', () => {
    const { state, tank } = setUp();
    const other = createUnit(state, 'mainTank', 'blue', 2.5, 4.5);
    tick(state, [moveTo(8.5, 2.5, tank.id, other.id)]);
    expect(tank.order).not.toBeNull();
    expect(other.order).not.toBeNull();
    expect(other.order).not.toEqual(tank.order);
  });

  it("leave out units that are gone or aren't the player's", () => {
    const { state, tank } = setUp();
    const enemy = createUnit(state, 'mainTank', 'red', 8.5, 4.5);
    tick(state, [moveTo(5.5, 2.5, 99, enemy.id, tank.id)]);
    expect(tank.order).toEqual({ type: 'move', x: 5.5, y: 2.5 });
    expect(enemy).toMatchObject({ order: null, travel: null, x: 8.5 });

    tick(state, [{ ...moveTo(5.5, 4.5, enemy.id), faction: 'red' }]);
    expect(enemy.order).not.toBeNull();
    tick(state, [stop(99, enemy.id)]);
    expect(enemy.order).not.toBeNull();
    expect(tank.order).not.toBeNull();
  });

  it('repeat a mission exactly, given at the same ticks with the same seed (A-1.31)', () => {
    const play = (commands: readonly CommandAtTick[]) => {
      const { state, tank } = setUp();
      createUnit(state, 'rifleInfantry', 'blue', 3.5, 3.5);
      runTicks(state, 200, commands);
      return { state, tank };
    };
    const commands: CommandAtTick[] = [
      { tick: 1, command: moveTo(9.5, 3.5, 1, 2) },
      { tick: 30, command: stop(1) },
      { tick: 30, command: moveTo(4.5, 1.5, 2) },
      { tick: 60, command: moveTo(2.5, 4.5, 1) },
    ];
    const first = play(commands);
    expect(play(commands).state).toEqual(first.state);
    // The commands did something.
    expect(first.tank).toMatchObject({ x: 2.5, y: 4.5 });
    expect(play([]).state).not.toEqual(first.state);
  });

  it('are applied at the tick they are listed for, also when a run is continued', () => {
    const { state, tank } = setUp();
    const commands: CommandAtTick[] = [
      { tick: 3, command: moveTo(9.5, 2.5, tank.id) },
      { tick: 6, command: stop(tank.id) },
    ];
    const isOrdered = [1, 2, 3, 4, 5, 6].map(() => {
      runTicks(state, 1, commands);
      return tank.order !== null;
    });
    expect(isOrdered).toEqual([false, false, true, true, true, false]);
  });
});
