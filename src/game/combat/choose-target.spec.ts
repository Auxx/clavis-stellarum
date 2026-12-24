import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import type { Faction } from '../faction';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { indexUnits } from '../units/unit-index';
import type { UnitType, WeaponType } from '../values';
import { chooseTarget } from './choose-target';

function setUp() {
  const row = '.'.repeat(29);
  const state = missionOn(`B${row}`, ...Array<string>(20).fill(`.${row}`), `${row}R`);
  const add = (type: UnitType, faction: Faction, x: number, y: number) =>
    createUnit(state, type, faction, x, y);
  const choose = (weapon: WeaponType & UnitType) => {
    const shooter = add(weapon, 'blue', 10.5, 10.5);
    return chooseTarget(state, indexUnits(state), shooter, weapon);
  };
  return { state, add, choose };
}

describe('chooseTarget (AC-UNT-004.4)', () => {
  it('picks the enemy it does most damage to, though another is nearer', () => {
    const { add, choose } = setUp();
    add('mainTank', 'red', 11.5, 10.5);
    const infantry = add('rifleInfantry', 'red', 14.5, 10.5);
    expect(choose('rifleInfantry')).toBe(infantry);
  });

  it('prefers vehicles with rockets', () => {
    const { add, choose } = setUp();
    add('rifleInfantry', 'red', 11.5, 10.5);
    const tank = add('mainTank', 'red', 14.5, 10.5);
    expect(choose('rocketInfantry')).toBe(tank);
  });

  it('picks the nearest of those it does the same damage to', () => {
    const { add, choose } = setUp();
    add('harvester', 'red', 14.5, 10.5);
    const near = add('mainTank', 'red', 10.5, 13.5);
    add('mobileCamp', 'red', 10.5, 6.5);
    expect(choose('mainTank')).toBe(near);
  });

  it('takes the lower id of two that are exactly as good, wherever they are in the grid', () => {
    const { add, choose } = setUp();
    // To the right, in a later cell of the grid, and added first.
    const first = add('mainTank', 'red', 13.5, 10.5);
    add('mainTank', 'red', 7.5, 10.5);
    expect(choose('mainTank')).toBe(first);
  });

  it('picks only enemies in range that still stand', () => {
    const { add, choose } = setUp();
    add('mainTank', 'blue', 11.5, 10.5);
    add('mainTank', 'red', 12.5, 10.5).health = 0;
    add('mainTank', 'red', 17.5, 10.5);
    expect(choose('mainTank')).toBeUndefined();
  });
});

describe('an enemy wall (AC-BLD-006.6)', () => {
  const wall = (state: ReturnType<typeof setUp>['state'], x: number, y: number) =>
    placeBuilding(state, 'wall', 'red', x, y, { finished: true });

  it('is chosen when nothing else is in range, the nearest one first', () => {
    const { state, choose } = setUp();
    wall(state, 14, 10);
    const near = wall(state, 12, 10);
    // Out of range.
    placeBuilding(state, 'fuelPlant', 'red', 20, 10, { finished: true });
    expect(choose('mainTank')).toBe(near);
  });

  it.each([true, false])('comes after a building that is farther (finished: %s)', (finished) => {
    const { state, choose } = setUp();
    wall(state, 12, 10);
    const plant = placeBuilding(state, 'fuelPlant', 'red', 14, 10, { finished });
    wall(state, 10, 12);
    expect(choose('mainTank')).toBe(plant);
  });

  it('comes after a unit that the weapon hardly hurts', () => {
    const { state, add, choose } = setUp();
    wall(state, 12, 10);
    const tank = add('mainTank', 'red', 14.5, 10.5);
    expect(choose('rifleInfantry')).toBe(tank);
  });
});
