import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import { tileAt, tileIndex, TileKind } from '../map/map-data';
import { type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import type { HarvestPhase } from './harvesting';

// The game's code is compiled without the DOM's types, where this is declared.
declare function structuredClone<T>(value: T): T;

const { harvesterLoad, gatherTime, unloadTime, substratePerFieldTile } = VALUES.economy;
const FINISHED = { finished: true };

/** Open ground of 40 by 12 tiles, with substrate on the tiles given. */
function openMap(...field: [x: number, y: number][]): MissionState {
  const rows = Array.from({ length: 12 }, (_, y) =>
    Array.from({ length: 40 }, (_, x) => (field.some(([a, b]) => a === x && b === y) ? 's' : '.')),
  );
  (rows[0] as string[])[0] = 'B';
  (rows[11] as string[])[39] = 'R';
  return missionOn(...rows.map((row) => row.join('')));
}

/** A refinery with enough fuel to work at full speed. */
function addRefinery(state: MissionState, x: number, y: number, faction: Faction = 'blue') {
  if (!state.buildings.some((b) => b.type === 'fuelPlant' && b.faction === faction)) {
    placeBuilding(state, 'fuelPlant', faction, faction === 'blue' ? 2 : 36, 0, FINISHED);
  }
  return placeBuilding(state, 'substrateRefinery', faction, x, y, FINISHED);
}

const addHarvester = (state: MissionState, x: number, y: number, faction: Faction = 'blue') =>
  createUnit(state, 'harvester', faction, x, y);
const stored = (state: MissionState, faction: Faction = 'blue') =>
  state.resources[faction].substrate - VALUES.start.substrate;
const left = (state: MissionState, x: number, y: number) =>
  state.map.substrate[tileIndex(state.map, x, y)];
const phaseOf = (unit: Unit) => unit.harvest?.phase;
const loadOf = (unit: Unit) => unit.harvest?.load ?? 0;

/** Runs ticks until something is so, and returns how many it took. */
function runUntil(state: MissionState, isSo: () => boolean, limit = 4000): number {
  for (let ticks = 1; ticks <= limit; ticks++) {
    tick(state);
    if (isSo()) return ticks;
  }
  throw new Error(`not so after ${limit} ticks`);
}
const runToPhase = (state: MissionState, unit: Unit, phase: HarvestPhase) =>
  runUntil(state, () => phaseOf(unit) === phase);

const command = (type: 'move' | 'stop' | 'gather', unit: Unit, x = 0, y = 0): Command =>
  type === 'stop'
    ? { type, faction: 'blue', unitIds: [unit.id] }
    : { type, faction: 'blue', unitIds: [unit.id], x, y };
const unloadAt = (unit: Unit, buildingId: number): Command => ({
  type: 'unload',
  faction: 'blue',
  unitIds: [unit.id],
  buildingId,
});

describe('a harvester without an order (AC-ECO-002.1)', () => {
  it('gathers a full load from the nearest field, unloads at the nearest refinery and repeats', () => {
    const state = openMap([18, 5], [30, 5]);
    addRefinery(state, 34, 5);
    addRefinery(state, 10, 5);
    const harvester = addHarvester(state, 15.5, 5.5);

    runToPhase(state, harvester, 'gathering');
    expect(Math.hypot(harvester.x - 18.5, harvester.y - 5.5)).toBeLessThan(0.1);
    expect(runToPhase(state, harvester, 'returning')).toBe(secondsToTicks(gatherTime));
    expect(loadOf(harvester)).toBe(harvesterLoad);

    runToPhase(state, harvester, 'unloading');
    expect(harvester.x).toBeLessThan(15);
    expect(runUntil(state, () => stored(state) > 0)).toBe(secondsToTicks(unloadTime));
    expect(stored(state)).toBe(harvesterLoad);
    expect(loadOf(harvester)).toBe(0);

    runUntil(state, () => stored(state) === 2 * harvesterLoad);
    expect(left(state, 18, 5)).toBe(substratePerFieldTile - 2 * harvesterLoad);
    expect(left(state, 30, 5)).toBe(substratePerFieldTile);
  });

  it('goes to its gathering point first when a factory made it', () => {
    const state = openMap([20, 5]);
    placeBuilding(state, 'fuelPlant', 'blue', 2, 0, FINISHED);
    const factory = placeBuilding(state, 'vehicleFactory', 'blue', 10, 1, FINISHED);
    factory.production = { queue: ['harvester'], progress: 1e9, rally: { x: 5.5, y: 9.5 } };
    tick(state);
    const [harvester] = state.units as [Unit];
    runUntil(state, () => Math.hypot(harvester.x - 5.5, harvester.y - 9.5) < 0.1);
    runToPhase(state, harvester, 'gathering');
  });

  it('waits full until there is a finished refinery of its own', () => {
    const state = openMap([10, 5]);
    addRefinery(state, 20, 5, 'red');
    // Without its camp centre it doesn't rise by itself.
    const own = placeBuilding(state, 'substrateRefinery', 'blue', 5, 5, {
      finished: false,
      campId: 999,
    });
    placeBuilding(state, 'fuelPlant', 'blue', 2, 0, FINISHED);
    const harvester = addHarvester(state, 12.5, 5.5);
    runToPhase(state, harvester, 'returning');
    runTicks(state, 200);
    expect(phaseOf(harvester)).toBe('returning');
    expect(harvester.travel).toBeNull();
    own.finished = true;
    runUntil(state, () => stored(state) === harvesterLoad);
    expect(stored(state, 'red')).toBe(0);
  });

  it('takes its load to another refinery when the one it is going to is gone', () => {
    const state = openMap([15, 5]);
    const near = addRefinery(state, 10, 5);
    addRefinery(state, 25, 5);
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'unloading');
    near.health = 0;
    tick(state);
    expect(stored(state)).toBe(0);
    expect(loadOf(harvester)).toBe(harvesterLoad);
    runToPhase(state, harvester, 'unloading');
    expect(harvester.x).toBeGreaterThan(22);
    runUntil(state, () => stored(state) === harvesterLoad);
  });

  it('is plain data that goes on the same way from a copy (A-1.13)', () => {
    const state = openMap([15, 5], [16, 5]);
    addRefinery(state, 10, 5);
    addHarvester(state, 14.5, 5.5);
    addHarvester(state, 14.5, 7.5);
    runTicks(state, 300);
    const copy = structuredClone(state);
    runTicks(state, 500);
    runTicks(copy, 500);
    expect(copy).toEqual(state);
  });
});

describe('counting substrate (AC-ECO-002.2, 002.6)', () => {
  it('adds nothing until unloading has finished, and unloads slower without enough fuel', () => {
    const state = openMap([15, 5]);
    // One fuel plant for a refinery and four factories covers about half the need.
    placeBuilding(state, 'fuelPlant', 'blue', 2, 0, FINISHED);
    placeBuilding(state, 'substrateRefinery', 'blue', 10, 5, FINISHED);
    for (let i = 0; i < 4; i++) {
      placeBuilding(state, 'vehicleFactory', 'blue', 24 + i * 4, 0, FINISHED);
    }
    const { substrateRefinery, vehicleFactory, fuelPlant } = VALUES.buildings;
    const need = substrateRefinery.fuelNeeded + 4 * vehicleFactory.fuelNeeded;
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'unloading');
    const needed = Math.ceil((secondsToTicks(unloadTime) * need) / fuelPlant.fuelProduced);
    runTicks(state, needed - 1);
    expect(stored(state)).toBe(0);
    expect(loadOf(harvester)).toBe(harvesterLoad);
    tick(state);
    expect(stored(state)).toBe(harvesterLoad);
  });

  it('loses the load of a harvester that is destroyed on the way or while unloading', () => {
    for (const phase of ['returning', 'unloading'] as const) {
      const state = openMap([15, 5]);
      addRefinery(state, 8, 5);
      const harvester = addHarvester(state, 15.5, 5.5);
      runToPhase(state, harvester, phase);
      if (phase === 'unloading') runTicks(state, secondsToTicks(unloadTime) - 1);
      harvester.health = 0;
      runTicks(state, 100);
      expect(state.units).toEqual([]);
      expect(stored(state)).toBe(0);
      expect(left(state, 15, 5)).toBe(substratePerFieldTile - harvesterLoad);
    }
  });
});

describe('fields (AC-ECO-002.3, 002.4)', () => {
  it('lose what is gathered, tile by tile, and an empty tile becomes ground for good', () => {
    const state = openMap([15, 5], [16, 5]);
    addRefinery(state, 10, 5);
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    runTicks(state, secondsToTicks(gatherTime) / 2);
    expect(left(state, 15, 5)).toBeCloseTo(substratePerFieldTile - harvesterLoad / 2);
    expect(left(state, 16, 5)).toBe(substratePerFieldTile);

    runUntil(state, () => left(state, 15, 5) === 0);
    expect(tileAt(state.map, 15, 5)).toBe(TileKind.Ground);
    expect(tileAt(state.map, 16, 5)).toBe(TileKind.Substrate);
    runTicks(state, 2000);
    expect(left(state, 15, 5)).toBe(0);
    expect(tileAt(state.map, 15, 5)).toBe(TileKind.Ground);
    expect(stored(state)).toBe(2 * substratePerFieldTile);
  });

  it('fills up at the next tile when one runs out halfway', () => {
    const state = openMap([15, 5], [16, 5]);
    state.map.substrate[tileIndex(state.map, 15, 5)] = harvesterLoad / 4;
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'returning');
    expect(loadOf(harvester)).toBe(harvesterLoad);
    expect(left(state, 15, 5)).toBe(0);
    expect(left(state, 16, 5)).toBe(substratePerFieldTile - 0.75 * harvesterLoad);
  });

  it('send a harvester on to the next nearest field when they run out', () => {
    const state = openMap([12, 5], [26, 5], [36, 5]);
    addRefinery(state, 6, 5);
    const harvester = addHarvester(state, 13.5, 5.5);
    runUntil(state, () => left(state, 12, 5) === 0);
    runUntil(state, () => (left(state, 26, 5) ?? 0) < substratePerFieldTile);
    expect(phaseOf(harvester)).toBe('gathering');
    expect(left(state, 36, 5)).toBe(substratePerFieldTile);
  });

  it('that are all empty make it deliver the rest and wait, and the player is told once', () => {
    const state = openMap([12, 5]);
    state.map.substrate[tileIndex(state.map, 12, 5)] = 1.5 * harvesterLoad;
    addRefinery(state, 6, 5);
    const harvester = addHarvester(state, 12.5, 5.5);
    const told: unknown[] = [];
    for (let i = 0; i < 2000; i++) {
      tick(state);
      told.push(...state.events.filter(({ type }) => type === 'noFieldLeft'));
    }
    expect(stored(state)).toBe(1.5 * harvesterLoad);
    expect(told).toEqual([
      {
        type: 'noFieldLeft',
        id: harvester.id,
        faction: 'blue',
        x: expect.closeTo(12.5, 0),
        y: expect.closeTo(5.5, 0),
      },
    ]);
    expect(harvester.travel).toBeNull();
    expect(phaseOf(harvester)).toBe('looking');
  });

  it('that are walled off count as none', () => {
    const state = missionOn('B...#..s', '....#...', '....#..R');
    addHarvester(state, 1.5, 1.5);
    tick(state);
    expect(state.events).toEqual([expect.objectContaining({ type: 'noFieldLeft' })]);
  });
});

describe('several harvesters (AC-ECO-002.5)', () => {
  /** Runs 5 minutes and expects each to deliver in every minute and a half. */
  function expectAllDeliver(state: MissionState, harvesters: Unit[]) {
    const last = harvesters.map(() => 0);
    const loads = harvesters.map(loadOf);
    let most = 0;
    for (let i = 1; i <= secondsToTicks(300); i++) {
      tick(state);
      const unloading = harvesters.filter((unit) => phaseOf(unit) === 'unloading');
      most = Math.max(most, unloading.length);
      harvesters.forEach((unit, n) => {
        if (loadOf(unit) < (loads[n] as number)) last[n] = i;
        loads[n] = loadOf(unit);
        expect(i - (last[n] as number)).toBeLessThan(secondsToTicks(90));
      });
    }
    expect(most).toBe(1);
  }

  it('share a field and a refinery for 5 minutes, one unloading at a time', () => {
    const field = Array.from({ length: 25 }, (_, i): [number, number] => [
      20 + (i % 5),
      3 + Math.floor(i / 5),
    ]);
    const state = openMap(...field);
    addRefinery(state, 10, 5);
    expectAllDeliver(
      state,
      [2, 4, 6, 8].map((y) => addHarvester(state, 15.5, y + 0.5)),
    );
  });

  it('share when a lane one tile wide is the only way', () => {
    const state = missionOn(
      'B.........####...ssssss.',
      '..........####...ssssss.',
      '.................ssssss.',
      '..........####...ssssss.',
      '..........####...ssssssR',
    );
    placeBuilding(state, 'fuelPlant', 'blue', 0, 3, FINISHED);
    placeBuilding(state, 'substrateRefinery', 'blue', 4, 1, FINISHED);
    expectAllDeliver(
      state,
      [0, 1, 2, 3].map((y) => addHarvester(state, 15.5, y + 0.5)),
    );
  });

  it('share the last tile rather than go to a field far away', () => {
    const state = openMap([10, 5], [38, 5]);
    addRefinery(state, 5, 5);
    const all = [addHarvester(state, 12.5, 4.5), addHarvester(state, 12.5, 6.5)];
    runUntil(state, () => all.every((unit) => phaseOf(unit) === 'gathering'));
    expect(left(state, 38, 5)).toBe(substratePerFieldTile);
    runUntil(state, () => stored(state) === 2 * harvesterLoad);
  });

  it('unload in the order in which they came', () => {
    const state = openMap([15, 3], [15, 5], [15, 7]);
    addRefinery(state, 10, 5);
    const all = [3, 5, 7].map((y) => addHarvester(state, 15.5, y + 0.5));
    const came: number[] = [];
    const unloaded: number[] = [];
    for (let i = 0; i < 1000 && unloaded.length < 3; i++) {
      tick(state);
      for (const unit of all) {
        if (phaseOf(unit) === 'waiting' && !came.includes(unit.id)) came.push(unit.id);
        if (phaseOf(unit) === 'unloading' && !unloaded.includes(unit.id)) unloaded.push(unit.id);
      }
    }
    expect(unloaded).toHaveLength(3);
    expect(unloaded).toEqual(came);
  });
});

describe('orders to a harvester (REQ-CTL-002)', () => {
  it('to gather at a place send it there again and again, not to a nearer field', () => {
    const state = openMap([14, 5], [28, 5]);
    addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 12.5, 5.5);
    tick(state, [command('gather', harvester, 28.4, 5.6)]);
    runUntil(state, () => stored(state) === 2 * harvesterLoad);
    expect(left(state, 28, 5)).toBe(substratePerFieldTile - 2 * harvesterLoad);
    expect(left(state, 14, 5)).toBe(substratePerFieldTile);
    // That field is empty now, and it goes on at another.
    runUntil(state, () => stored(state) === 3 * harvesterLoad);
  });

  it('to gather make a full one unload first', () => {
    const state = openMap([14, 5], [20, 5]);
    addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'returning');
    tick(state, [command('gather', harvester, 20.5, 5.5)]);
    runUntil(state, () => stored(state) === harvesterLoad);
    runToPhase(state, harvester, 'gathering');
    expect(harvester.x).toBeCloseTo(20.5, 0);
  });

  it('to unload send it to that refinery, with less than a full load too', () => {
    const state = openMap([14, 5]);
    addRefinery(state, 8, 5);
    const far = addRefinery(state, 28, 5);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    runTicks(state, 50);
    const load = loadOf(harvester);
    expect(load).toBeLessThan(harvesterLoad);
    tick(state, [unloadAt(harvester, far.id)]);
    runToPhase(state, harvester, 'unloading');
    expect(harvester.x).toBeGreaterThan(26);
    runUntil(state, () => stored(state) > 0);
    expect(stored(state)).toBeCloseTo(load);
    // Then it goes on by itself.
    runToPhase(state, harvester, 'gathering');
  });

  it('to unload with nothing on board send it there, and it goes on from there', () => {
    const state = openMap([14, 5]);
    const refinery = addRefinery(state, 28, 5);
    const harvester = addHarvester(state, 14.5, 5.5);
    tick(state, [unloadAt(harvester, refinery.id)]);
    runUntil(state, () => harvester.x > 26);
    runToPhase(state, harvester, 'gathering');
    expect(stored(state)).toBe(0);
  });

  it('to unload do nothing for a building that is no finished refinery of its own', () => {
    const state = openMap([14, 5]);
    const red = addRefinery(state, 20, 5, 'red');
    const rising = placeBuilding(state, 'substrateRefinery', 'blue', 20, 9, {
      finished: false,
      campId: 999,
    });
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 26, 9, FINISHED);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    for (const { id } of [red, rising, plant, { id: 999 }]) {
      tick(state, [unloadAt(harvester, id)]);
      expect(phaseOf(harvester)).toBe('gathering');
    }
  });

  it('to move are carried out before it harvests again, with its load', () => {
    const state = openMap([14, 5]);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    runTicks(state, 50);
    const load = loadOf(harvester);
    tick(state, [command('move', harvester, 30.5, 9.5)]);
    runUntil(state, () => harvester.order === null);
    expect(Math.hypot(harvester.x - 30.5, harvester.y - 9.5)).toBeLessThan(0.1);
    expect(loadOf(harvester)).toBe(load);
    runToPhase(state, harvester, 'gathering');
  });

  it('to stop make it stay until the next order (AC-CTL-002.5)', () => {
    const state = openMap([14, 5]);
    addRefinery(state, 28, 5);
    const harvester = addHarvester(state, 8.5, 5.5);
    runTicks(state, 20);
    tick(state, [command('stop', harvester)]);
    const { x } = harvester;
    runTicks(state, 400);
    expect(harvester.x).toBe(x);
    expect(harvester.travel).toBeNull();
    tick(state, [command('gather', harvester, 14.5, 5.5)]);
    runToPhase(state, harvester, 'gathering');
  });

  it('to gather or unload are ignored by other units, and off the map', () => {
    const state = openMap([14, 5]);
    const refinery = addRefinery(state, 28, 5);
    const tank = createUnit(state, 'mainTank', 'blue', 8.5, 5.5);
    const harvester = addHarvester(state, 14.5, 5.5);
    tick(state, [command('stop', harvester)]);
    tick(state, [
      command('gather', tank, 14.5, 5.5),
      unloadAt(tank, refinery.id),
      command('gather', harvester, -3, 5),
      command('gather', harvester, NaN, 5),
    ]);
    expect(tank).toMatchObject({ order: null, travel: null });
    expect(tank.harvest).toBeUndefined();
    expect(phaseOf(harvester)).toBe('stopped');
  });
});
