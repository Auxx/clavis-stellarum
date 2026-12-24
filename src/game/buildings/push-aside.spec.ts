import { describe, expect, it } from 'vitest';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { deepestOverlap, missionOn } from '../testing/units';
import { createUnit, startTravel, type Unit } from '../units/unit';
import { UNIT_RADIUS } from '../units/unit-sizes';
import { tick } from '../mission';
import { placeBuilding } from './building';
import { cutsOffTooMuch, pushAside } from './push-aside';

const OPEN = [
  'B..........',
  '...........',
  '...........',
  '...........',
  '...........',
  '...........',
  '..........R',
];

/** The rock-bound room of three rows: a building across it cuts it in two. */
const ROOM = ['###########', '#B........#', '#.........#', '#........R#', '###########'];

/** Places a camp centre on the 3 × 3 tiles from a tile and pushes units aside. */
function build(state: MissionState, x: number, y: number) {
  placeBuilding(state, 'campCentre', 'blue', x, y, { finished: false });
  pushAside(state, [{ x, y, width: 3, height: 3 }]);
}

/** Whether the unit stands where nothing blocks it, with room to spare for rock and buildings. */
function stands(state: MissionState, unit: Unit): boolean {
  const radius = Math.min(UNIT_RADIUS[unit.type], 0.4) - 1e-6;
  const offsets: [number, number][] = [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
  ];
  return offsets.every(
    ([dx, dy]) => !isBlocked(state.blocked, Math.floor(unit.x + dx), Math.floor(unit.y + dy)),
  );
}

describe('moving units aside (AC-BLD-002.8)', () => {
  it('moves a unit on the new tiles to the nearest free place', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 3.6, 3.5);
    build(state, 3, 2);
    expect(stands(state, tank)).toBe(true);
    // The nearest free tile is on the left.
    expect(tank.x).toBeLessThan(3);
    expect(tank.y).toBeCloseTo(3.5, 0);
    expect(Math.hypot(tank.x - 3.6, tank.y - 3.5)).toBeLessThan(1.5);
  });

  it('moves units that stand on the edge, whose body reaches in', () => {
    const state = missionOn(...OPEN);
    const near = createUnit(state, 'mainTank', 'blue', 2.9, 3.5);
    const far = createUnit(state, 'mainTank', 'blue', 1.5, 5.5);
    build(state, 3, 2);
    expect(near.x).toBeLessThan(2.9);
    expect(stands(state, near)).toBe(true);
    expect(far.x).toBe(1.5);
    expect(far.y).toBe(5.5);
  });

  it('leaves units that are not in the way where they are, with their orders', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 9.5, 6.5);
    tank.order = { type: 'move', x: 9.5, y: 5.5 };
    startTravel(tank, 9.5, 5.5);
    build(state, 3, 2);
    expect(tank).toMatchObject({ x: 9.5, y: 6.5, order: { type: 'move', x: 9.5, y: 5.5 } });
    expect(tank.travel?.y).toBe(5.5);
  });

  it('puts a crowd on free tiles without overlap, whichever faction', () => {
    const state = missionOn(...OPEN);
    const crowd: Unit[] = [];
    for (let i = 0; i < 9; i++) {
      const type = i % 3 === 0 ? 'harvester' : i % 3 === 1 ? 'mainTank' : 'rifleInfantry';
      crowd.push(
        createUnit(
          state,
          type,
          i % 2 === 0 ? 'blue' : 'red',
          3.5 + (i % 3),
          2.5 + Math.floor(i / 3),
        ),
      );
    }
    build(state, 3, 2);
    for (const unit of crowd) expect(stands(state, unit)).toBe(true);
    expect(deepestOverlap(state.units)).toBeLessThan(1e-6);
  });

  it('keeps units on the map and off rock when the building is at the edge', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 0.5, 0.5);
    const other = createUnit(state, 'mainTank', 'blue', 1.5, 1.5);
    build(state, 0, 0);
    for (const unit of [tank, other]) {
      expect(stands(state, unit)).toBe(true);
      expect(unit.x).toBeGreaterThanOrEqual(0);
      expect(unit.y).toBeGreaterThanOrEqual(0);
    }
    expect(deepestOverlap(state.units)).toBeLessThan(1e-6);
  });

  it('uses the tiles that are really free where rock is near', () => {
    const state = missionOn(
      '#########',
      '#B......#',
      '#.......#',
      '#.......#',
      '#.......#',
      '#######R#',
    );
    const tank = createUnit(state, 'mainTank', 'blue', 3.5, 1.2);
    build(state, 2, 1);
    expect(stands(state, tank)).toBe(true);
    // Not above it, where there is only rock.
    expect(tank.x).toBeLessThan(2);
  });

  it('moves a unit out of a part of the room that the building cuts off', () => {
    const state = missionOn(...ROOM);
    // The building takes x 3 to 5 and the whole height, leaving 2 columns on the left and 4 on the right.
    const trapped = createUnit(state, 'mainTank', 'blue', 1.5, 2.5);
    const inside = createUnit(state, 'mainTank', 'blue', 4.5, 2.5);
    const outside = createUnit(state, 'mainTank', 'blue', 8.5, 1.5);
    build(state, 3, 1);
    expect(trapped.x).toBeGreaterThan(6);
    expect(inside.x).toBeGreaterThan(6);
    expect(outside.x).toBe(8.5);
    for (const unit of [trapped, inside, outside]) expect(stands(state, unit)).toBe(true);
    expect(deepestOverlap(state.units)).toBeLessThan(1e-6);
  });

  it('gives a moved unit a new place to hold and no old position to blend from', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 4.5, 3.5);
    tank.prevX = 4.4;
    build(state, 3, 2);
    expect(tank.hold).toEqual({ x: tank.x, y: tank.y });
    expect(tank.prevX).toBe(tank.x);
    expect(tank.prevY).toBe(tank.y);
  });

  it('keeps a moved unit going where it was sent, on a path that is searched anew', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 4.5, 3.5);
    tank.order = { type: 'move', x: 9.5, y: 3.5 };
    startTravel(tank, 9.5, 3.5);
    tick(state);
    build(state, 3, 2);
    expect(tank.order).toEqual({ type: 'move', x: 9.5, y: 3.5 });
    expect(tank.travel).toMatchObject({ x: 9.5, y: 3.5, path: null, pathVersion: -1 });
    for (let i = 0; i < 400 && tank.order; i++) tick(state);
    expect(tank.order).toBeNull();
    expect(Math.hypot(tank.x - 9.5, tank.y - 3.5)).toBeLessThan(1);
    expect(stands(state, tank)).toBe(true);
  });

  it('sends back to the search a path that leads through the new building', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 0.5, 3.5);
    startTravel(tank, 9.5, 3.5);
    tank.order = { type: 'move', x: 9.5, y: 3.5 };
    tick(state);
    expect(tank.travel?.path).not.toBeNull();
    build(state, 3, 2);
    expect(tank.travel?.path).toBeNull();
    for (let i = 0; i < 600 && tank.order; i++) tick(state);
    expect(tank.x).toBeGreaterThan(8);
  });

  it('does not let a moved unit go back to a place inside the building', () => {
    const state = missionOn(...OPEN);
    const tank = createUnit(state, 'mainTank', 'blue', 4.5, 3.5);
    // Standing where it was pushed to, it was meant to return to the building's tile.
    tank.hold = { x: 4.5, y: 3.5 };
    const bystander = createUnit(state, 'mainTank', 'blue', 8.5, 5.5);
    bystander.hold = { x: 4.5, y: 2.5 };
    build(state, 3, 2);
    expect(bystander.hold).toEqual({ x: 8.5, y: 5.5 });
    for (let i = 0; i < 100; i++) tick(state);
    for (const unit of [tank, bystander]) expect(stands(state, unit)).toBe(true);
  });

  it('is never in the way of a unit that goes about its business afterwards', () => {
    const state = missionOn(...OPEN);
    const units = [0, 1, 2, 3].map((i) =>
      createUnit(state, 'rifleInfantry', 'blue', 3.5 + i * 0.5, 3.5),
    );
    build(state, 3, 2);
    for (let i = 0; i < 100; i++) tick(state);
    for (const unit of units) expect(stands(state, unit)).toBe(true);
    expect(deepestOverlap(state.units)).toBeLessThan(1e-3);
  });
});

describe('several rectangles at once (AC-BLD-006.5)', () => {
  /** A rock-bound room of three rows, which a column of three tiles closes. */
  const GAPPED = ['###########', '#B........#', '#.........#', '#........R#', '###########'];
  const column = (y: number) => ({ x: 5, y, width: 1, height: 1 });

  it('cuts the map only when they close it together, though none does alone', () => {
    const state = missionOn(...GAPPED);
    const maxPocket = 4;
    expect(cutsOffTooMuch(state.blocked, [column(1)], maxPocket)).toBe(false);
    expect(cutsOffTooMuch(state.blocked, [column(2)], maxPocket)).toBe(false);
    expect(cutsOffTooMuch(state.blocked, [column(3)], maxPocket)).toBe(false);
    expect(cutsOffTooMuch(state.blocked, [column(1), column(2), column(3)], maxPocket)).toBe(true);
    expect(cutsOffTooMuch(state.blocked, [column(1), column(2)], maxPocket)).toBe(false);
  });

  it('ignores the parts that are off the map', () => {
    const state = missionOn(...GAPPED);
    const off = { x: -2, y: -2, width: 3, height: 3 };
    expect(cutsOffTooMuch(state.blocked, [off, { x: 20, y: 1, width: 2, height: 2 }], 4)).toBe(
      false,
    );
  });

  it('pushes units off all of them, in one search', () => {
    const state = missionOn(...OPEN);
    const units = [3.5, 4.5, 5.5].map((x) => createUnit(state, 'rifleInfantry', 'blue', x, 3.5));
    const rects = [3, 4, 5].map((x) => ({ x, y: 3, width: 1, height: 1 }));
    for (const rect of rects)
      placeBuilding(state, 'wall', 'blue', rect.x, rect.y, { finished: false });
    pushAside(state, rects);
    for (const unit of units) expect(stands(state, unit)).toBe(true);
  });
});
