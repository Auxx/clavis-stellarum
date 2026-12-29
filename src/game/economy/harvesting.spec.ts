import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import type { Faction } from '../faction';
import { tileAt, tileIndex, TileKind } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import type { Harvest, HarvestPhase } from './harvesting';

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
    expect(runUntil(state, () => loadOf(harvester) === 0)).toBe(secondsToTicks(unloadTime));
    expect(stored(state)).toBe(harvesterLoad);

    runUntil(state, () => stored(state) === 2 * harvesterLoad);
    expect(left(state, 18, 5)).toBe(substratePerFieldTile - 2 * harvesterLoad);
    expect(left(state, 30, 5)).toBe(substratePerFieldTile);
  });

  it('goes to its rally point first when a factory made it', () => {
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
  it('unloads slower without enough fuel', () => {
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
    expect(needed).toBeGreaterThan(secondsToTicks(unloadTime));
    runTicks(state, needed - 1);
    expect(stored(state)).toBeLessThan(harvesterLoad);
    expect(loadOf(harvester)).toBeGreaterThan(0);
    tick(state);
    expect(stored(state)).toBe(harvesterLoad);
    expect(loadOf(harvester)).toBe(0);
  });

  it.each(['blue', 'red'] as const)(
    'unloads slower during a flare, for %s (AC-ECO-005.3)',
    (faction) => {
      const state = openMap([15, 5]);
      addRefinery(state, 10, 5, faction);
      placeBuilding(state, 'vehicleFactory', faction, 24, 5, FINISHED);
      const { substrateRefinery, vehicleFactory, fuelPlant } = VALUES.buildings;
      const need = substrateRefinery.fuelNeeded + vehicleFactory.fuelNeeded;
      const production = fuelPlant.fuelProduced * VALUES.flares.fuelFraction;
      expect(production).toBeLessThan(need);
      const harvester = addHarvester(state, 15.5, 5.5, faction);
      runToPhase(state, harvester, 'unloading');
      state.tick = secondsToTicks(VALUES.flares.first);
      const needed = Math.ceil((secondsToTicks(unloadTime) * need) / production);
      expect(needed).toBeGreaterThan(secondsToTicks(unloadTime));
      runTicks(state, needed - 1);
      expect(stored(state, faction)).toBeLessThan(harvesterLoad);
      expect(loadOf(harvester)).toBeGreaterThan(0);
      tick(state);
      expect(stored(state, faction)).toBe(harvesterLoad);
      expect(loadOf(harvester)).toBe(0);
    },
  );

  it('adds nothing while the harvester is away from the refinery', () => {
    const state = openMap([15, 5]);
    addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'unloading');
    harvester.x += 8;
    harvester.hold.x += 8;
    runUntil(state, () => stored(state) > 0);
    expect(harvester.x).toBeLessThan(13);
  });

  it('loses the load of a harvester that is destroyed on the way', () => {
    const state = openMap([15, 5]);
    addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'returning');
    harvester.health = 0;
    runTicks(state, 100);
    expect(state.units).toEqual([]);
    expect(stored(state)).toBe(0);
    expect(left(state, 15, 5)).toBe(substratePerFieldTile - harvesterLoad);
  });
});

describe('unloading bit by bit (AC-ECO-002.2)', () => {
  const unloadTicks = secondsToTicks(unloadTime);

  /** A harvester that has just begun to unload a load. */
  function beginUnloading(load = harvesterLoad) {
    const state = openMap([15, 5]);
    const refinery = addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 15.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    // As if the field had held no more than this.
    state.map.substrate[tileIndex(state.map, 15, 5)] = 0;
    (harvester.harvest as Harvest).load = load;
    tick(state, [unloadAt(harvester, refinery.id)]);
    runToPhase(state, harvester, 'unloading');
    return { state, refinery, harvester };
  }

  it('has moved a third of the load after a third of the time, rounded down', () => {
    const { state, harvester } = beginUnloading();
    runTicks(state, unloadTicks / 3);
    expect(stored(state)).toBe(Math.floor(harvesterLoad / 3));
    expect(loadOf(harvester)).toBe(harvesterLoad - Math.floor(harvesterLoad / 3));
    runTicks(state, unloadTicks / 3);
    expect(stored(state)).toBe(Math.floor((harvesterLoad * 2) / 3));
  });

  it.each([harvesterLoad, harvesterLoad / 2, 77.77, 0.5])(
    'keeps load and stored substrate together at %s in every tick, and delivers all of it',
    (load) => {
      const { state, harvester } = beginUnloading(load);
      for (let i = 1; i <= unloadTicks; i++) {
        tick(state);
        expect(stored(state) + loadOf(harvester)).toBeCloseTo(load, 9);
        if (i < unloadTicks) {
          expect(loadOf(harvester)).toBeGreaterThan(0);
          // Whole units only, until the last tick moves all that is left.
          expect(Number.isInteger(stored(state))).toBe(true);
        }
      }
      expect(loadOf(harvester)).toBe(0);
      expect(stored(state)).toBeCloseTo(load, 9);
      if (Number.isInteger(load)) expect(stored(state)).toBe(load);
    },
  );

  it.each([harvesterLoad, harvesterLoad / 2])(
    'takes the same time for a load of %s (D-21.5)',
    (load) => {
      const { state, harvester } = beginUnloading(load);
      expect(runUntil(state, () => loadOf(harvester) === 0)).toBe(unloadTicks);
    },
  );

  it('counts whole units while the refinery is slow', () => {
    const { state, harvester } = beginUnloading();
    placeBuilding(state, 'vehicleFactory', 'blue', 24, 5, FINISHED);
    placeBuilding(state, 'vehicleFactory', 'blue', 30, 5, FINISHED);
    let ticks = 0;
    while (loadOf(harvester) > 0 && ticks < 1000) {
      tick(state);
      ticks++;
      expect(Number.isInteger(stored(state))).toBe(true);
    }
    expect(ticks).toBeGreaterThan(unloadTicks);
    expect(stored(state)).toBe(harvesterLoad);
  });

  /** Half way through, with what has arrived by then. */
  function halfWay() {
    const setUp = beginUnloading();
    runTicks(setUp.state, unloadTicks / 2);
    const delivered = stored(setUp.state);
    expect(delivered).toBe(harvesterLoad / 2);
    return { ...setUp, delivered };
  }

  it('delivers nothing more from a harvester that is destroyed (AC-ECO-002.6)', () => {
    const { state, harvester, delivered } = halfWay();
    harvester.health = 0;
    runTicks(state, 200);
    expect(state.units).toEqual([]);
    expect(stored(state)).toBe(delivered);
  });

  it.each(['move', 'stop'] as const)('delivers nothing more after the order to %s', (type) => {
    const { state, harvester, delivered } = halfWay();
    tick(state, [command(type, harvester, 30.5, 9.5)]);
    for (let i = 0; i < 100; i++) {
      tick(state);
      expect(stored(state)).toBe(delivered);
    }
    expect(loadOf(harvester)).toBe(harvesterLoad - delivered);
  });

  it('lets one that was ordered away fill up again first (D-21.1)', () => {
    const { state, harvester, delivered } = halfWay();
    state.map.substrate[tileIndex(state.map, 15, 5)] = substratePerFieldTile;
    tick(state, [command('move', harvester, 20.5, 5.5)]);
    runToPhase(state, harvester, 'gathering');
    expect(stored(state)).toBe(delivered);
    runToPhase(state, harvester, 'unloading');
    expect(loadOf(harvester)).toBe(harvesterLoad);
  });

  it('starts anew, for the full time, after the harvester was pushed away', () => {
    const { state, harvester, delivered } = halfWay();
    harvester.x += 8;
    harvester.hold.x += 8;
    tick(state);
    expect(phaseOf(harvester)).toBe('returning');
    expect(stored(state)).toBe(delivered);
    runToPhase(state, harvester, 'unloading');
    expect(stored(state)).toBe(delivered);
    expect(runUntil(state, () => loadOf(harvester) === 0)).toBe(unloadTicks);
    expect(stored(state)).toBe(harvesterLoad);
  });

  it('takes the rest to another refinery when its own is destroyed (D-21.11)', () => {
    const { state, refinery, harvester, delivered } = halfWay();
    addRefinery(state, 25, 5);
    refinery.health = 0;
    tick(state);
    expect(stored(state)).toBe(delivered);
    runToPhase(state, harvester, 'unloading');
    expect(harvester.x).toBeGreaterThan(22);
    expect(stored(state)).toBe(delivered);
    expect(runUntil(state, () => loadOf(harvester) === 0)).toBe(unloadTicks);
    expect(stored(state)).toBe(harvesterLoad);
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

  it('that run out again are told again once another was found in between', () => {
    const state = openMap([12, 5]);
    addRefinery(state, 6, 5);
    addHarvester(state, 12.5, 5.5);
    const isTold = () => state.events.some(({ type }) => type === 'noFieldLeft');
    runUntil(state, isTold);
    // As when more of the map is revealed.
    const index = tileIndex(state.map, 14, 5);
    state.map.tiles[index] = TileKind.Substrate;
    state.map.substrate[index] = harvesterLoad;
    runUntil(state, isTold);
  });

  it('lose exactly what is delivered, also when loads and tiles do not divide evenly', () => {
    const state = openMap([14, 5], [15, 5], [16, 5]);
    [130.3, 77.77, 201.1].forEach((amount, i) => {
      state.map.substrate[tileIndex(state.map, 14 + i, 5)] = amount;
    });
    addRefinery(state, 8, 5);
    addHarvester(state, 14.5, 5.5);
    addHarvester(state, 16.5, 5.5);
    runTicks(state, 4000);
    expect(state.map.substrate.every((amount) => amount === 0)).toBe(true);
    expect(stored(state)).toBeCloseTo(130.3 + 77.77 + 201.1, 3);
  });

  it('are gathered only from near by, so one that is pushed away goes back first', () => {
    const state = openMap([14, 5]);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'gathering');
    runTicks(state, 10);
    harvester.x += 6;
    harvester.hold.x += 6;
    const before = left(state, 14, 5);
    runUntil(state, () => left(state, 14, 5) !== before);
    expect(Math.hypot(harvester.x - 14.5, harvester.y - 5.5)).toBeLessThan(2);
  });

  it('are looked for by one harvester at a time, and each gets its turn', () => {
    const state = missionOn('B.......#..s', '........#...', '........#..R');
    const all = Array.from({ length: 24 }, (_, i) =>
      addHarvester(state, (i % 8) + 0.5, Math.floor(i / 8) + 0.5),
    );
    const told = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const before = all.map((unit) => unit.harvest?.retryTick ?? 0);
      tick(state);
      // Looking in vain is what sets the time to look again.
      const looked = all.filter((unit, n) => (unit.harvest?.retryTick ?? 0) !== before[n]);
      expect(looked.length).toBeLessThanOrEqual(1);
      for (const event of state.events) if (event.type === 'noFieldLeft') told.add(event.id);
    }
    expect(told.size).toBe(24);
  });

  it('that are walled off count as none', () => {
    const state = missionOn('B...#..s', '....#...', '....#..R');
    addHarvester(state, 1.5, 1.5);
    tick(state);
    expect(state.events).toEqual([expect.objectContaining({ type: 'noFieldLeft' })]);
  });
});

describe('several harvesters (AC-ECO-002.5)', () => {
  /** Runs 5 minutes and expects each to deliver again within a number of seconds. */
  function expectAllDeliver(state: MissionState, harvesters: Unit[], within: number) {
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
        expect(i - (last[n] as number)).toBeLessThan(secondsToTicks(within));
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
      45,
    );
  });

  /** Four harvesters on one side of a wall, with the refinery on the other. */
  function setUpLane(...rows: string[]): [MissionState, Unit[]] {
    const state = missionOn(...rows);
    placeBuilding(state, 'fuelPlant', 'blue', 0, 3, FINISHED);
    placeBuilding(state, 'substrateRefinery', 'blue', 4, 1, FINISHED);
    return [state, [0, 1, 2, 3].map((y) => addHarvester(state, 15.5, y + 0.5))];
  }

  it('share when a lane two tiles wide is the only way', () => {
    const wall = '..........####...ssssss.';
    const lane = '.................ssssss.';
    const [state, all] = setUpLane(`B${wall.slice(1)}`, wall, lane, lane, `${wall.slice(1)}R`);
    expectAllDeliver(state, all, 45);
  });

  it('get past each other in the end in a lane one tile wide (D-21.9)', () => {
    const wall = '..........####...ssssss.';
    const lane = '.................ssssss.';
    const [state, all] = setUpLane(`B${wall.slice(1)}`, wall, lane, wall, `${wall.slice(1)}R`);
    expectAllDeliver(state, all, 150);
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

  it('to gather in a field that is walled off send it to the one nearest to itself', () => {
    const state = missionOn('B..s....#..s', '........#...', '........#..R');
    const harvester = addHarvester(state, 5.5, 1.5);
    tick(state, [command('gather', harvester, 11.5, 0.5)]);
    let farthest = 0;
    runUntil(state, () => {
      farthest = Math.max(farthest, harvester.x);
      return phaseOf(harvester) === 'gathering';
    });
    expect(farthest).toBeLessThan(6);
    expect(harvester.x).toBeCloseTo(3.5, 0);
  });

  it('to gather or unload replace a move that is under way (AC-CTL-002.6)', () => {
    const state = openMap([14, 5]);
    const refinery = addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 16.5, 5.5);
    tick(state, [command('move', harvester, 38.5, 5.5)]);
    runTicks(state, 20);
    tick(state, [command('gather', harvester, 14.5, 5.5)]);
    runToPhase(state, harvester, 'returning');
    tick(state, [command('move', harvester, 38.5, 5.5)]);
    runTicks(state, 20);
    tick(state, [unloadAt(harvester, refinery.id)]);
    runUntil(state, () => stored(state) === harvesterLoad);
    expect(harvester.x).toBeLessThan(14);
  });

  it('to unload do not make it start over when given again at the refinery', () => {
    const state = openMap([14, 5]);
    const refinery = addRefinery(state, 8, 5);
    const harvester = addHarvester(state, 14.5, 5.5);
    runToPhase(state, harvester, 'unloading');
    for (let i = 1; i < secondsToTicks(unloadTime); i++) {
      tick(state, [unloadAt(harvester, refinery.id)]);
    }
    expect(stored(state)).toBeLessThan(harvesterLoad);
    tick(state, [unloadAt(harvester, refinery.id)]);
    expect(stored(state)).toBe(harvesterLoad);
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
    runUntil(state, () => loadOf(harvester) === 0);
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

describe('fields that have not been seen (AC-ECO-002.1)', () => {
  /** The same as `openMap`, but blue knows only what it has seen. */
  function covered(...field: [x: number, y: number][]): MissionState {
    const rows = Array.from({ length: 12 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) =>
        x === 0 && y === 0
          ? 'B'
          : x === 39 && y === 11
            ? 'R'
            : field.some(([a, b]) => a === x && b === y)
              ? 's'
              : '.',
      ).join(''),
    );
    return coveredMissionOn(...rows);
  }

  it('are not gone to, and count as none left', () => {
    const state = covered([20, 6]);
    const harvester = addHarvester(state, 5.5, 6.5);
    tick(state);
    expect(state.events).toMatchObject([{ type: 'noFieldLeft', id: harvester.id }]);
    runTicks(state, 60);
    expect(harvester.travel).toBeNull();
  });

  it('are gone to once anyone has seen them, also when they are out of sight again', () => {
    const state = covered([20, 6]);
    const harvester = addHarvester(state, 5.5, 6.5);
    const scout = createUnit(state, 'rifleInfantry', 'blue', 24.5, 6.5);
    tick(state);
    expect(harvester.harvest).toMatchObject({
      phase: 'goingToField',
      tile: tileIndex(state.map, 20, 6),
    });
    state.units = state.units.filter((unit) => unit !== scout);
    const later = addHarvester(state, 5.5, 8.5);
    runTicks(state, 3);
    expect(phaseOf(later)).toBe('goingToField');
  });

  it('are passed over for a known one that is farther away', () => {
    const state = covered([12, 6], [28, 6]);
    const harvester = addHarvester(state, 5.5, 6.5);
    createUnit(state, 'rifleInfantry', 'blue', 28.5, 6.5);
    tick(state);
    expect(harvester.harvest?.tile).toBe(tileIndex(state.map, 28, 6));
  });
});

describe("an opponent's harvesters (AC-WAR-008.3)", () => {
  /** A block of field tiles. */
  const block = (left: number, top: number, width: number, height: number) =>
    Array.from({ length: width * height }, (_, i): [number, number] => [
      left + (i % width),
      top + Math.floor(i / width),
    ]);

  /** Counts how often each harvester has begun to unload while ticks run. */
  function countDeliveries(state: MissionState, harvesters: Unit[], seconds: number): number[] {
    const counts = harvesters.map(() => 0);
    const before = harvesters.map(phaseOf);
    for (let i = 0; i < secondsToTicks(seconds); i++) {
      tick(state);
      harvesters.forEach((unit, n) => {
        const phase = phaseOf(unit);
        if (phase === 'unloading' && before[n] !== 'unloading') (counts[n] as number)++;
        before[n] = phase;
      });
    }
    return counts;
  }

  it('find the field that their refinery sees, and go on for ten minutes', () => {
    const rows = Array.from({ length: 12 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) => {
        if (x === 0 && y === 0) return 'B';
        return x >= 20 && x < 26 && y >= 2 && y < 9 ? 's' : '.';
      }).join(''),
    );
    const state = coveredMissionOn(...rows);
    addRefinery(state, 29, 5, 'green');
    const two = [4, 7].map((y) => addHarvester(state, 33.5, y + 0.5, 'green'));
    const counts = countDeliveries(state, two, 600);
    // Each takes less than 45 seconds, as the player's do.
    for (const count of counts) expect(count).toBeGreaterThan(600 / 45);
    expect(stored(state, 'green')).toBeGreaterThan(1000);
  });

  it('use up a field as the player does, and go on to the next one', () => {
    const state = openMap([20, 5], [6, 5]);
    addRefinery(state, 24, 5, 'green');
    const two = [4, 7].map((y) => addHarvester(state, 22.5, y + 0.5, 'green'));
    runUntil(state, () => left(state, 20, 5) === 0);
    runUntil(state, () => left(state, 6, 5) === 0, 20_000);
    runUntil(state, () => stored(state, 'green') === 2 * substratePerFieldTile);
    expect(two.map(loadOf)).toEqual([0, 0]);
  });

  it("share a field with the player's, each bringing it to their own side", () => {
    const state = openMap(...block(18, 4, 4, 4));
    addRefinery(state, 10, 5);
    addRefinery(state, 27, 5, 'green');
    const all = [
      ...[4, 7].map((y) => addHarvester(state, 15.5, y + 0.5)),
      ...[4, 7].map((y) => addHarvester(state, 25.5, y + 0.5, 'green')),
    ];
    const counts = countDeliveries(state, all, 300);
    for (const count of counts) expect(count).toBeGreaterThan(300 / 45);
    const gone = 16 * substratePerFieldTile - state.map.substrate.reduce((a, b) => a + b, 0);
    const carried = all.reduce((sum, unit) => sum + loadOf(unit), 0);
    expect(stored(state) + stored(state, 'green') + carried).toBeCloseTo(gone, 3);
  });

  it('get nothing from the research and boosts of the player', () => {
    const state = openMap([20, 5]);
    state.bonuses = ['largerLoads', 'supplyHack', 'betterRefining', 'fasterHarvesters'];
    addRefinery(state, 24, 5, 'green');
    const harvester = addHarvester(state, 20.5, 5.5, 'green');
    runToPhase(state, harvester, 'gathering');
    expect(runToPhase(state, harvester, 'returning')).toBe(secondsToTicks(gatherTime));
    expect(loadOf(harvester)).toBe(harvesterLoad);
    runUntil(state, () => stored(state, 'green') === harvesterLoad);
  });

  describe('whose refinery is lost', () => {
    it.each(['destroyed', 'hijacked'])('(%s) go on to the nearest one left', (how) => {
      const state = openMap(...block(4, 4, 3, 3));
      const near = addRefinery(state, 9, 5, 'green');
      addRefinery(state, 34, 5, 'green');
      const far = addRefinery(state, 28, 5, 'green');
      const two = [3, 8].map((y) => addHarvester(state, 8.5, y + 0.5, 'green'));
      runUntil(state, () => stored(state, 'green') > 0);
      if (how === 'destroyed') near.health = 0;
      else near.faction = 'blue';
      for (const unit of two) {
        runUntil(state, () => phaseOf(unit) === 'unloading' && unit.x > 20);
        expect(unit.harvest?.refineryId).toBe(far.id);
      }
      expect(stored(state)).toBe(0);
    });

    it('wait with their load where they are when none is left and the scenario names no place to flee to', () => {
      const state = openMap(...block(18, 4, 3, 3));
      const only = addRefinery(state, 24, 5, 'green');
      const two = [3, 8].map((y) => addHarvester(state, 22.5, y + 0.5, 'green'));
      runUntil(state, () => stored(state, 'green') > 0);
      only.health = 0;
      runTicks(state, secondsToTicks(60));
      const places = two.map(({ x, y }) => ({ x, y }));
      runTicks(state, secondsToTicks(20));
      expect(two.map(({ x, y }) => ({ x, y }))).toEqual(places);
      expect(two.map(phaseOf)).toEqual(['returning', 'returning']);
      for (const unit of two) expect(loadOf(unit)).toBeGreaterThan(0);
    });
  });
});

describe("the last refinery of an opponent's (AC-WAR-008.5)", () => {
  const REFUGE = { x: 36, y: 10 };
  /** Two refineries of Shinsei's with a field each, and six harvesters. */
  function setUp() {
    const rows = Array.from({ length: 20 }, (_, y) =>
      Array.from({ length: 50 }, (_, x) => {
        if (x === 0 && y === 0) return 'B';
        return y >= 4 && y < 8 && ((x >= 4 && x < 8) || (x >= 20 && x < 24)) ? 's' : '.';
      }).join(''),
    );
    const state = createMission({
      scenario: {
        name: 'fleeing',
        map: { name: 'fleeing', rows },
        uncovered: true,
        opponentHarvests: { faction: 'green', refuge: { dx: REFUGE.x, dy: REFUGE.y } },
        units: [10, 12, 14, 26, 28, 30].map((dx) => ({
          type: 'harvester',
          faction: 'green',
          dx,
          dy: 9,
        })),
        buildings: [
          { type: 'fuelPlant', faction: 'green', dx: 44, dy: 2 },
          { type: 'substrateRefinery', faction: 'green', dx: 10, dy: 5 },
          { type: 'substrateRefinery', faction: 'green', dx: 26, dy: 5 },
          // The refuge is in the middle of a camp, with buildings on it.
          { type: 'vehicleFactory', faction: 'green', dx: 35, dy: 9 },
        ],
      },
      seed: 1,
    });
    const refineries = state.buildings.filter(({ type }) => type === 'substrateRefinery');
    return { state, refineries, harvesters: [...state.units] };
  }
  const fromRefuge = ({ x, y }: Unit) => Math.hypot(x - REFUGE.x - 0.5, y - REFUGE.y - 0.5);

  it.each(['destroyed', 'hijacked'])('(%s) makes all flee to the camp and stay there', (how) => {
    const { state, refineries, harvesters } = setUp();
    // Until some carry a load and one unloads.
    runTicks(state, secondsToTicks(20));
    runUntil(state, () => harvesters.some((unit) => phaseOf(unit) === 'unloading'));
    const loads = harvesters.map(loadOf);
    expect(Math.max(...loads)).toBeGreaterThan(0);
    for (const refinery of refineries) {
      if (how === 'destroyed') refinery.health = 0;
      else refinery.faction = 'blue';
    }
    tick(state);
    expect(harvesters.map(phaseOf)).toEqual(harvesters.map(() => 'fleeing'));
    const inFields = state.map.substrate.reduce((a, b) => a + b, 0);
    runTicks(state, secondsToTicks(60));
    for (const unit of harvesters) expect(fromRefuge(unit)).toBeLessThan(6);
    const places = harvesters.map(({ x, y }) => ({ x, y }));
    for (let i = 0; i < secondsToTicks(60); i++) {
      tick(state);
      expect(harvesters.every(({ order, travel }) => !order && !travel)).toBe(true);
    }
    expect(harvesters.map(loadOf)).toEqual(loads);
    expect(harvesters.map(({ x, y }) => ({ x, y }))).toEqual(places);
    expect(state.map.substrate.reduce((a, b) => a + b, 0)).toBe(inFields);
    expect(state.units).toHaveLength(6);
  });

  it('does not make them flee while another is left', () => {
    const { state, refineries, harvesters } = setUp();
    runTicks(state, secondsToTicks(10));
    (refineries[1] as { health: number }).health = 0;
    runTicks(state, secondsToTicks(120));
    expect(harvesters.map(phaseOf)).not.toContain('fleeing');
    expect(harvesters.every(({ x }) => x < 25)).toBe(true);
  });

  it('makes one that was held up on the way set out again', () => {
    const { state, refineries, harvesters } = setUp();
    runTicks(state, 10);
    for (const refinery of refineries) refinery.health = 0;
    runTicks(state, secondsToTicks(5));
    const [first] = harvesters as [Unit];
    first.order = null;
    first.travel = null;
    first.hold = { x: first.x, y: first.y };
    expect(fromRefuge(first)).toBeGreaterThan(10);
    runTicks(state, secondsToTicks(60));
    expect(fromRefuge(first)).toBeLessThan(6);
  });

  it("leaves the player's harvesters alone", () => {
    const { state, refineries } = setUp();
    const own = addHarvester(state, 24.5, 9.5);
    for (const refinery of refineries) refinery.health = 0;
    runToPhase(state, own, 'returning');
    runTicks(state, secondsToTicks(20));
    expect(phaseOf(own)).toBe('returning');
    expect(own.x).toBeLessThan(27);
  });
});
