import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../faction';
import { UNIT_TYPES, VALUES } from '../values';
import { createUnit, soldiersShown, type UnitStore } from './unit';

// Its type is in the DOM types, which game logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

function emptyStore(): UnitStore {
  return { units: [], nextId: 1, bonuses: [] };
}

describe('createUnit', () => {
  it('gives the next id, full health from VALUES, a loaded weapon and no order, and adds the unit', () => {
    const state = emptyStore();
    const first = createUnit(state, 'mainTank', 'blue', 3.5, 4.5);
    const second = createUnit(state, 'harvester', 'red', 10.5, 11.5);
    expect(first).toEqual({
      id: 1,
      type: 'mainTank',
      faction: 'blue',
      x: 3.5,
      y: 4.5,
      prevX: 3.5,
      prevY: 4.5,
      hullAngle: 0,
      turretAngle: 0,
      prevHullAngle: 0,
      prevTurretAngle: 0,
      health: VALUES.units.mainTank.health,
      nextShotTick: 0,
      nextAlertTick: 0,
      order: null,
      targetId: null,
      travel: null,
      hold: { x: 3.5, y: 4.5 },
    });
    expect(second.id).toBe(2);
    expect(second.health).toBe(VALUES.units.harvester.health);
    expect(state.units).toEqual([first, second]);
    expect(state.units[0]).toBe(first);
  });

  it('is plain data that can be cloned', () => {
    const state = emptyStore();
    createUnit(state, 'rifleInfantry', 'blue', 1, 2);
    expect(structuredClone(state)).toStrictEqual(state);
  });

  it('gives a red and a blue unit of the same type the same values (AC-UNT-001.1)', () => {
    for (const type of UNIT_TYPES) {
      const [a, b] = FACTIONS.map((faction) => createUnit(emptyStore(), type, faction, 5, 5));
      expect(a).toBeDefined();
      expect({ ...a, faction: 'x' }).toEqual({ ...b, faction: 'x' });
    }
  });
});

describe('soldiersShown', () => {
  const full = VALUES.units.rifleInfantry.health;

  function squad(health: number) {
    const unit = createUnit(emptyStore(), 'rifleInfantry', 'blue', 0, 0);
    unit.health = health;
    return unit;
  }

  it('is 4 at full health, 1 below a quarter, and 3 and 2 in between (AC-UNT-002.2)', () => {
    expect(soldiersShown({ bonuses: [] }, squad(full))).toBe(4);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.76))).toBe(4);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.75))).toBe(3);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.51))).toBe(3);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.5))).toBe(2);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.26))).toBe(2);
    expect(soldiersShown({ bonuses: [] }, squad(full * 0.25))).toBe(1);
    expect(soldiersShown({ bonuses: [] }, squad(1))).toBe(1);
  });

  it('counts a squad as one unit with one health value (AC-UNT-002.1)', () => {
    const state = emptyStore();
    createUnit(state, 'rifleInfantry', 'blue', 0, 0);
    expect(state.units).toHaveLength(1);
    expect(state.units[0]?.health).toBe(full);
  });
});
