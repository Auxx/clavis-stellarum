import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { type Building, placeBuilding } from './building';
import { buildingAt } from './queries';

const WIDE = Array.from({ length: 24 }, (_, y) =>
  y === 0 ? 'B' + '.'.repeat(39) : y === 23 ? '.'.repeat(39) + 'R' : '.'.repeat(40),
);

/** An open map with a finished fuel plant, a barracks at 10..11 × 8..9 and a vehicle factory at 20..22 × 8..10. */
function setUp(finished = true) {
  const state = missionOn(...WIDE);
  placeBuilding(state, 'fuelPlant', 'blue', 2, 8, { finished: true });
  const barracks = placeBuilding(state, 'barracks', 'blue', 10, 8, { finished });
  const factory = placeBuilding(state, 'vehicleFactory', 'blue', 20, 8, { finished });
  return { state, barracks, factory };
}

const enqueue = (building: Building, unitType: UnitType, faction = 'blue' as const): Command => ({
  type: 'enqueue',
  faction,
  buildingId: building.id,
  unitType,
});
const dequeue = (building: Building, index: number): Command => ({
  type: 'dequeue',
  faction: 'blue',
  buildingId: building.id,
  index,
});
const setRally = (building: Building, x: number, y: number): Command => ({
  type: 'setRally',
  faction: 'blue',
  buildingId: building.id,
  x,
  y,
});
const run = (state: MissionState, ticks: number) => {
  for (let i = 0; i < ticks; i++) tick(state);
};
const ticksFor = (type: UnitType) => secondsToTicks(VALUES.units[type].buildTime);
const queueOf = (building: Building) => building.production?.queue ?? [];
/** The only unit in the mission. */
function theUnit(state: MissionState): Unit {
  const [unit] = state.units;
  if (!unit) throw new Error('no unit');
  return unit;
}
const waterOf = (state: MissionState) => state.resources.blue.water;

describe('queueing (AC-BLD-003.2, 003.3)', () => {
  it('adds a unit and takes its full cost at once', () => {
    const { state, factory } = setUp();
    tick(state, [enqueue(factory, 'mainTank')]);
    expect(queueOf(factory)).toEqual(['mainTank']);
    expect(state.resources.blue.substrate).toBe(
      VALUES.start.substrate - VALUES.units.mainTank.substrate,
    );
    expect(waterOf(state)).toBe(VALUES.start.water - VALUES.units.mainTank.water);
  });

  it('lets barracks make infantry and vehicle factories make vehicles only', () => {
    const { state, barracks, factory } = setUp();
    tick(state, [
      enqueue(barracks, 'rifleInfantry'),
      enqueue(barracks, 'rocketInfantry'),
      enqueue(barracks, 'mainTank'),
      enqueue(factory, 'mainTank'),
      enqueue(factory, 'harvester'),
      enqueue(factory, 'mobileCamp'),
      enqueue(factory, 'rifleInfantry'),
      enqueue(factory, 'nonsense' as UnitType),
    ]);
    expect(queueOf(barracks)).toEqual(['rifleInfantry', 'rocketInfantry']);
    expect(queueOf(factory)).toEqual(['mainTank', 'harvester', 'mobileCamp']);
  });

  it('refuses a sixth unit and changes nothing', () => {
    const { state, barracks } = setUp();
    state.resources.blue.water = 10000;
    tick(
      state,
      Array.from({ length: 5 }, () => enqueue(barracks, 'rifleInfantry')),
    );
    const water = waterOf(state);
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    expect(queueOf(barracks)).toHaveLength(5);
    expect(waterOf(state)).toBe(water);
  });

  it('refuses a unit the player cannot afford', () => {
    const { state, barracks } = setUp();
    state.resources.blue.water = VALUES.units.rifleInfantry.water - 1;
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    expect(queueOf(barracks)).toEqual([]);
    expect(waterOf(state)).toBe(VALUES.units.rifleInfantry.water - 1);
  });

  it('refuses unfinished buildings, other factions and unknown buildings', () => {
    const { state, barracks } = setUp(false);
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    expect(queueOf(barracks)).toEqual([]);
    barracks.finished = true;
    tick(state, [
      enqueue(barracks, 'rifleInfantry', 'red' as 'blue'),
      { type: 'enqueue', faction: 'blue', buildingId: 9999, unitType: 'rifleInfantry' },
    ]);
    expect(queueOf(barracks)).toEqual([]);
    expect(waterOf(state)).toBe(VALUES.start.water);
  });
});

describe('cancelling (AC-BLD-003.3)', () => {
  it('removes a waiting unit and returns its full cost', () => {
    const { state, factory } = setUp();
    tick(state, [enqueue(factory, 'mainTank'), enqueue(factory, 'harvester')]);
    tick(state, [dequeue(factory, 1)]);
    expect(queueOf(factory)).toEqual(['mainTank']);
    expect(state.resources.blue.substrate).toBe(
      VALUES.start.substrate - VALUES.units.mainTank.substrate,
    );
    expect(waterOf(state)).toBe(VALUES.start.water - VALUES.units.mainTank.water);
  });

  it('removes the unit in progress, returns its full cost and starts the next from the beginning', () => {
    const { state, factory } = setUp();
    tick(state, [enqueue(factory, 'mainTank'), enqueue(factory, 'harvester')]);
    run(state, 50);
    tick(state, [dequeue(factory, 0)]);
    expect(queueOf(factory)).toEqual(['harvester']);
    expect(factory.production?.progress).toBeLessThan(2);
    expect(state.resources.blue.substrate).toBe(
      VALUES.start.substrate - VALUES.units.harvester.substrate,
    );
  });

  it('ignores an index that is not in the queue', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    tick(state, [dequeue(barracks, 1), dequeue(barracks, -1), dequeue(barracks, 0.5)]);
    expect(queueOf(barracks)).toEqual(['rifleInfantry']);
  });
});

describe('progress (AC-ECO-004.3)', () => {
  it('finishes the first unit after its build time at full fuel', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    const needed = ticksFor('rifleInfantry');
    run(state, needed - 2);
    expect(state.units).toHaveLength(0);
    run(state, 2);
    expect(state.units.map(({ type }) => type)).toEqual(['rifleInfantry']);
    expect(queueOf(barracks)).toEqual([]);
  });

  it('builds more slowly when fuel falls short', () => {
    const { state, barracks, factory } = setUp();
    // Barracks 20 + factory 40 = 60 needed; a 100 plant covers it. Add need to get 50%.
    for (let i = 0; i < 4; i++)
      placeBuilding(state, 'substrateRefinery', 'blue', 2 + i * 4, 14, { finished: true });
    const need = 20 + 40 + 4 * VALUES.buildings.substrateRefinery.fuelNeeded;
    const efficiency = VALUES.buildings.fuelPlant.fuelProduced / need;
    expect(efficiency).toBeLessThan(1);
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    run(state, Math.ceil(ticksFor('rifleInfantry') / efficiency) - 2);
    expect(state.units).toHaveLength(0);
    run(state, 2);
    expect(state.units).toHaveLength(1);
    expect(factory.production).toBeUndefined();
  });

  it('makes nothing in an unfinished building, and an unfinished building adds no need', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    barracks.finished = false;
    barracks.builtTicks = 0;
    run(state, ticksFor('rifleInfantry') + 5);
    expect(state.units).toHaveLength(0);
    expect(queueOf(barracks)).toEqual(['rifleInfantry']);
  });

  it('makes one unit at a time, one after the other', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry'), enqueue(barracks, 'rifleInfantry')]);
    run(state, ticksFor('rifleInfantry') + 1);
    expect(state.units).toHaveLength(1);
    run(state, ticksFor('rifleInfantry'));
    expect(state.units).toHaveLength(2);
  });
});

describe('leaving (AC-BLD-003.5)', () => {
  it('appears next to the building and moves to the gathering point just outside the exit', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    run(state, ticksFor('rifleInfantry'));
    const unit = theUnit(state);
    expect(unit.faction).toBe('blue');
    expect(buildingAt(state, { x: Math.floor(unit.x), y: Math.floor(unit.y) })).toBeUndefined();
    expect(Math.abs(unit.x - 11)).toBeLessThanOrEqual(2);
    expect(unit.y).toBeGreaterThan(10);
    expect(unit.travel).not.toBeNull();
    run(state, 120);
    expect(unit.travel).toBeNull();
    expect(unit.y).toBeGreaterThan(10);
    expect(unit.y).toBeLessThan(13);
  });

  it('goes to a gathering point set by the player', () => {
    const { state, barracks } = setUp();
    tick(state, [setRally(barracks, 30.5, 15.5), enqueue(barracks, 'rifleInfantry')]);
    run(state, ticksFor('rifleInfantry') + 400);
    const unit = theUnit(state);
    expect(Math.hypot(unit.x - 30.5, unit.y - 15.5)).toBeLessThan(1);
  });

  it('ignores a gathering point from another faction or on rock', () => {
    const { state, barracks } = setUp();
    tick(state, [{ ...setRally(barracks, 30.5, 15.5), faction: 'red' }]);
    expect(barracks.production?.rally ?? null).toBeNull();
  });
});

describe('a blocked exit (AC-BLD-003.6)', () => {
  /** Stands a unit on every free tile around the barracks. */
  function blockExit(state: MissionState) {
    const blockers = [];
    for (let x = 9; x <= 12; x++) {
      for (const y of [7, 10])
        blockers.push(createUnit(state, 'mainTank', 'red', x + 0.5, y + 0.5));
    }
    for (const x of [9, 12]) {
      for (const y of [8, 9]) blockers.push(createUnit(state, 'mainTank', 'red', x + 0.5, y + 0.5));
    }
    return blockers;
  }

  it('waits and leaves as soon as there is room, without advancing the queue', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry'), enqueue(barracks, 'rocketInfantry')]);
    const blockers = blockExit(state);
    const before = state.units.length;
    run(state, ticksFor('rifleInfantry') + 100);
    expect(state.units).toHaveLength(before);
    expect(queueOf(barracks)).toEqual(['rifleInfantry', 'rocketInfantry']);
    state.units = state.units.filter((unit) => !blockers.includes(unit));
    tick(state);
    expect(state.units.map(({ type }) => type)).toEqual(['rifleInfantry']);
    expect(queueOf(barracks)).toEqual(['rocketInfantry']);
    expect(barracks.production?.progress).toBeLessThan(2);
  });

  it('waits when the tiles around are rock or buildings', () => {
    const { state, barracks } = setUp();
    for (let x = 9; x <= 12; x++) {
      for (const y of [7, 10]) {
        if (!isBlocked(state.blocked, x, y))
          placeBuilding(state, 'gunTurret', 'blue', x, y, { finished: true });
      }
    }
    for (const x of [9, 12]) {
      for (const y of [8, 9]) placeBuilding(state, 'gunTurret', 'blue', x, y, { finished: true });
    }
    tick(state, [enqueue(barracks, 'rifleInfantry')]);
    run(state, ticksFor('rifleInfantry') + 20);
    expect(state.units).toHaveLength(0);
    expect(queueOf(barracks)).toEqual(['rifleInfantry']);
  });
});

describe('losing the building (AC-BLD-004.2)', () => {
  it('loses the queue with no refund when the building is destroyed', () => {
    const { state, barracks } = setUp();
    tick(state, [enqueue(barracks, 'rifleInfantry'), enqueue(barracks, 'rocketInfantry')]);
    const water = waterOf(state);
    barracks.health = 0;
    run(state, ticksFor('rifleInfantry') + 5);
    expect(state.buildings).not.toContain(barracks);
    expect(state.units).toHaveLength(0);
    expect(waterOf(state)).toBe(water);
  });
});
