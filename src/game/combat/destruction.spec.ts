import { describe, expect, it } from 'vitest';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { createUnit, type FactionUnit, type Unit } from '../units/unit';
import type { UnitType } from '../values';

/** 40 by 9 tiles of open ground. */
const OPEN = [`B${'.'.repeat(39)}`, ...Array<string>(7).fill('.'.repeat(40)), `${'.'.repeat(39)}R`];

function setUp() {
  const state = missionOn(...OPEN);
  const add = (type: UnitType, faction: Faction, x: number, y = 4.5) =>
    createUnit(state, type, faction, x, y);
  return { state, add };
}

const destroyed = (state: MissionState) => state.events.filter(({ type }) => type === 'destroyed');

function orderAt(state: MissionState, target: Unit, ...units: FactionUnit[]): void {
  tick(state, [
    {
      type: 'attack',
      faction: units[0]?.faction ?? 'blue',
      unitIds: units.map(({ id }) => id),
      targetId: target.id,
    },
  ]);
}

describe('destroying units (AC-UNT-006.1)', () => {
  it('removes a unit at zero health at the end of the tick', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'red', 10.5);
    const other = add('harvester', 'blue', 30.5);
    squad.health = 0;
    expect(state.units).toEqual([squad, other]);
    tick(state);
    expect(state.units).toEqual([other]);
  });

  it('leaves a damaged unit where it is', () => {
    const { state, add } = setUp();
    const squad = add('rifleInfantry', 'red', 10.5);
    squad.health = 0.5;
    tick(state);
    expect(state.units).toEqual([squad]);
    expect(state.events).toEqual([]);
  });

  it('records what was destroyed and where, for that tick only', () => {
    const { state, add } = setUp();
    const { id } = add('harvester', 'red', 10.5, 2.5);
    const { id: secondId } = add('mobileCamp', 'blue', 30.5, 6.5);
    for (const unit of state.units) unit.health = 0;
    tick(state);
    expect(state.events).toEqual([
      {
        type: 'destroyed',
        kind: 'unit',
        id,
        unitType: 'harvester',
        faction: 'red',
        x: 10.5,
        y: 2.5,
      },
      {
        type: 'destroyed',
        kind: 'unit',
        id: secondId,
        unitType: 'mobileCamp',
        faction: 'blue',
        x: 30.5,
        y: 6.5,
      },
    ]);
    tick(state);
    expect(state.events).toEqual([]);
  });

  it('counts all shots of the tick before anything is removed', () => {
    const { state, add } = setUp();
    const first = add('mainTank', 'blue', 2.5);
    const second = add('mainTank', 'red', 6.5);
    const helper = add('mainTank', 'blue', 2.5, 6.5);
    first.health = 1;
    second.health = 1;
    tick(state);
    expect(state.units).toEqual([helper]);
    // Each of the three fired, also the two that fell, and also at one already hit.
    expect(state.events.filter(({ type }) => type === 'fired')).toHaveLength(3);
    expect(destroyed(state).map((event) => event.type === 'destroyed' && event.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(state.events.slice(-2)).toEqual(destroyed(state));
  });

  it('drops the attack of the units aiming at it, on the same tick', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    // Too far to fire yet, so it is still on its way there.
    const chaser = add('rifleInfantry', 'blue', 30.5);
    const target = add('mobileCamp', 'red', 6.5);
    orderAt(state, target, tank, chaser);
    expect(tank.targetId).toBe(target.id);
    expect(chaser.travel).not.toBeNull();
    target.health = 1;
    // Until the tank has loaded its next shot, which destroys the target.
    for (let i = 0; i < 40 && state.units.includes(target); i++) tick(state);
    expect(state.units).toEqual([tank, chaser]);
    for (const unit of [tank, chaser]) {
      expect(unit).toMatchObject({ order: null, travel: null, targetId: null });
      expect(unit.hold).toEqual({ x: unit.x, y: unit.y });
    }
  });

  it('has a unit that chose the destroyed one for itself forget it, and keep its order', () => {
    const { state, add } = setUp();
    const tank = add('mainTank', 'blue', 2.5);
    const target = add('rifleInfantry', 'red', 6.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 2.5, y: 8.5 }]);
    expect(tank.targetId).toBe(target.id);
    target.health = 1;
    // Until the tank has loaded its next shot, which destroys the target.
    for (let i = 0; i < 40 && state.units.includes(target); i++) tick(state);
    expect(state.units).toEqual([tank]);
    expect(tank.targetId).toBeNull();
    expect(tank.order).toMatchObject({ type: 'move' });
  });
});

describe('health (AC-UNT-006.2)', () => {
  it('never goes up', () => {
    const { state, add } = setUp();
    add('mainTank', 'blue', 2.5);
    add('rocketInfantry', 'blue', 3.5, 2.5);
    add('harvester', 'blue', 2.5, 6.5);
    add('mainTank', 'red', 7.5);
    add('rifleInfantry', 'red', 7.5, 2.5);
    add('mobileCamp', 'red', 30.5);
    const health = new Map(state.units.map(({ id, health }) => [id, health]));
    for (let i = 0; i < 600; i++) {
      tick(state);
      for (const unit of state.units) {
        expect(unit.health).toBeLessThanOrEqual(health.get(unit.id) as number);
        health.set(unit.id, unit.health);
      }
    }
    // Something was hurt and something destroyed, so there was something to see.
    expect(state.units.length).toBeLessThan(6);
  });
});
