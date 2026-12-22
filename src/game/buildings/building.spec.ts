import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { FACTIONS } from '../faction';
import type { MissionState } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { BUILDING_TYPES, VALUES } from '../values';
import { distanceToBuilding, footprintOf, middleOf, placeBuilding } from './building';

// Its type is in the DOM types, which game logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

const FINISHED = { finished: true };
const OPEN = ['B........', '.........', '.........', '.........', '........R'];

/** The blocked tiles of the mission as text, `#` for each. */
function draw({ blocked }: MissionState): string[] {
  return Array.from({ length: blocked.height }, (_, y) =>
    Array.from({ length: blocked.width }, (_, x) => (isBlocked(blocked, x, y) ? '#' : '.')).join(
      '',
    ),
  );
}

describe('placeBuilding', () => {
  it('adds a building of every type with its health from VALUES', () => {
    for (const type of BUILDING_TYPES) {
      const state = missionOn(...OPEN);
      const building = placeBuilding(state, type, 'red', 2, 1, FINISHED);
      expect(building).toEqual({
        id: 1,
        type,
        faction: 'red',
        x: 2,
        y: 1,
        health: VALUES.buildings[type].health,
        builtTicks: secondsToTicks(VALUES.buildings[type].buildTime),
        finished: true,
        nextShotTick: 0,
        nextAlertTick: 0,
      });
      expect(state.buildings).toEqual([building]);
      expect(state.buildings[0]).toBe(building);
    }
  });

  it('starts an unfinished building at full health with no progress', () => {
    const building = placeBuilding(missionOn(...OPEN), 'barracks', 'blue', 2, 1, {
      finished: false,
    });
    expect(building).toMatchObject({
      health: VALUES.buildings.barracks.health,
      builtTicks: 0,
      finished: false,
    });
  });

  it('blocks exactly its tiles and raises the version of the grid, finished or not', () => {
    for (const finished of [true, false]) {
      const state = missionOn(...OPEN);
      const { version } = state.blocked;
      placeBuilding(state, 'substrateRefinery', 'blue', 2, 1, { finished });
      expect(draw(state)).toEqual([
        '.........',
        '..###....',
        '..###....',
        '.........',
        '.........',
      ]);
      expect(state.blocked.version).toBeGreaterThan(version);
    }
  });

  it('never gives a unit and a building the same id', () => {
    const state = missionOn(...OPEN);
    const ids = [
      createUnit(state, 'mainTank', 'blue', 0.5, 0.5).id,
      placeBuilding(state, 'gunTurret', 'blue', 2, 1, FINISHED).id,
      createUnit(state, 'mainTank', 'blue', 0.5, 2.5).id,
      placeBuilding(state, 'gunTurret', 'red', 4, 1, FINISHED).id,
    ];
    expect(new Set(ids).size).toBe(4);
  });

  it('refuses a place on rock, on another building or off the map, and changes nothing', () => {
    const state = missionOn('B...#...', '........', '.......R');
    placeBuilding(state, 'gunTurret', 'blue', 2, 1, FINISHED);
    const before = structuredClone(state);
    for (const [x, y] of [
      [3, 0],
      [1, 0],
      [6, 2],
      [-1, 1],
    ] as const) {
      expect(() => placeBuilding(state, 'barracks', 'blue', x, y, FINISHED)).toThrow();
    }
    expect(state).toEqual(before);
  });

  it('keeps the mission plain data that can be cloned (A-1.13)', () => {
    const state = missionOn(...OPEN);
    placeBuilding(state, 'campCentre', 'blue', 2, 1, FINISHED);
    expect(structuredClone(state)).toStrictEqual(state);
  });

  it('gives both factions the same building', () => {
    const [a, b] = FACTIONS.map((faction) =>
      placeBuilding(missionOn(...OPEN), 'barracks', faction, 2, 1, FINISHED),
    );
    expect({ ...a, faction: 'x' }).toEqual({ ...b, faction: 'x' });
  });
});

describe('the space a building takes', () => {
  const refinery = placeBuilding(missionOn(...OPEN), 'substrateRefinery', 'blue', 2, 1, FINISHED);

  it('is its size from VALUES, from its top-left tile', () => {
    expect(footprintOf(refinery)).toEqual({
      x: 2,
      y: 1,
      ...VALUES.buildings.substrateRefinery.size,
    });
  });

  it('has its middle between the tiles for an even size', () => {
    expect(middleOf(refinery)).toEqual({ x: 3.5, y: 2 });
  });

  it('is measured to its nearest edge, and is no distance away from inside', () => {
    expect(distanceToBuilding(refinery, { x: 3, y: 2.5 })).toBe(0);
    expect(distanceToBuilding(refinery, { x: 1.5, y: 2 })).toBe(0.5);
    expect(distanceToBuilding(refinery, { x: 4, y: 3.25 })).toBe(0.25);
    expect(distanceToBuilding(refinery, { x: 8, y: 7 })).toBe(5);
  });
});
