import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { type Building, placeBuilding } from '../buildings/building';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import { TEST_MISSION } from '../scenarios/test-mission';
import { runTicks } from '../testing/run-ticks';
import { countOf, setup, startRaid } from '../testing/raid-setup';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { nearestRaidTarget, nextRaids, raidPlan, raidsOnTheWay } from './raids';

// In Node and every browser, but not in the types of `src/game`, which have no platform.
declare function structuredClone<T>(value: T): T;

/** Something for the raids to head for, far from red's camp. */
const addTarget = (state: MissionState, y = 5): Building =>
  placeBuilding(state, 'fuelPlant', 'blue', 5, y, { finished: true });

describe('the raid schedule (AC-MIS-002.1)', () => {
  it('has raids 1 to 4 at the times and with the units in VALUES', () => {
    VALUES.raids.scheduled.forEach(({ time, units }, i) => {
      expect(raidPlan(i)).toEqual({ time, units });
    });
  });

  it('has raid 5 and later each 150 seconds after the one before, with the same units', () => {
    const last = VALUES.raids.scheduled[3]?.time as number;
    expect(raidPlan(4)).toEqual({ time: last + 150, units: VALUES.raids.repeating.units });
    expect(raidPlan(5)).toEqual({ time: last + 300, units: VALUES.raids.repeating.units });
    expect(raidPlan(9).time).toBe(last + 900);
  });

  it('sends raid 1 its time after the target entered the game, whenever that was', () => {
    const state = setup();
    // No target yet, for longer than several raids would take.
    state.tick = secondsToTicks(2000);
    tick(state);
    expect(state.raids.sent).toBe(0);
    addTarget(state);
    tick(state);
    state.tick += secondsToTicks(240) - 2;
    tick(state);
    expect(state.raids.sent).toBe(0);
    expect(state.units).toHaveLength(0);
    tick(state);
    expect(state.raids.sent).toBe(1);
    expect(countOf(state.units, 'rifleInfantry')).toBe(2);
    expect(state.units).toHaveLength(2);
  });

  it('sends raid 3 with its tank, and raid 5 with the repeating units', () => {
    const state = setup();
    addTarget(state);
    const third = startRaid(state, 2);
    expect([2, 1, 1]).toEqual([
      countOf(third, 'rifleInfantry'),
      countOf(third, 'rocketInfantry'),
      countOf(third, 'mainTank'),
    ]);
    const fifth = startRaid(state, 4);
    expect([3, 2, 2]).toEqual([
      countOf(fifth, 'rifleInfantry'),
      countOf(fifth, 'rocketInfantry'),
      countOf(fifth, 'mainTank'),
    ]);
  });

  it('sends one raid after the other, each at its own time and on the other route', () => {
    const state = setup();
    addTarget(state);
    tick(state);
    const start = state.tick;
    const { scheduled, repeating } = VALUES.raids;
    const last = scheduled[3]?.time as number;
    const expected = [
      ...scheduled,
      { time: last + repeating.interval, units: repeating.units },
      { time: last + 2 * repeating.interval, units: repeating.units },
    ];
    expected.forEach(({ time, units }, i) => {
      state.tick = start + secondsToTicks(time) - 2;
      tick(state);
      expect(state.raids.sent).toBe(i);
      state.units = [];
      tick(state);
      expect(state.raids.sent).toBe(i + 1);
      expect(state.raids.active.at(-1)?.route).toBe(i % 2 === 0 ? 1 : 2);
      for (const type of ['rifleInfantry', 'rocketInfantry', 'mainTank'] as const) {
        expect(countOf(state.units, type)).toBe(units[type]);
      }
    });
  });

  it('stops when the target is gone, and starts the timer anew with the next one', () => {
    const state = setup();
    const target = addTarget(state);
    startRaid(state, 0);
    state.units = [];
    // Just before raid 2 is due.
    state.tick += secondsToTicks(149);
    target.health = 0;
    runTicks(state, 2);
    state.tick += secondsToTicks(2000);
    runTicks(state, 2);
    expect(state.raids.sent).toBe(1);
    addTarget(state);
    tick(state);
    state.tick += secondsToTicks(150) - 2;
    tick(state);
    expect(state.raids.sent).toBe(1);
    tick(state);
    // The raids go on from where they were, at the full wait.
    expect(state.raids.sent).toBe(2);
    expect(countOf(state.units, 'rocketInfantry')).toBe(1);
  });

  it('does not start the timer anew while another target is left', () => {
    const state = setup();
    const target = addTarget(state);
    addTarget(state, 10);
    tick(state);
    const due = state.raids.nextTick;
    target.health = 0;
    runTicks(state, 3);
    expect(state.raids.nextTick).toBe(due);
  });

  it('gives each raid on its way its number, which it keeps when others are gone', () => {
    const state = setup();
    addTarget(state);
    startRaid(state, 0);
    startRaid(state, 1);
    startRaid(state, 2);
    expect(state.raids.active.map(({ number }) => number)).toEqual([1, 2, 3]);
    const third = state.raids.active[2]?.unitIds ?? [];
    state.units = state.units.filter(({ id }) => third.includes(id));
    runTicks(state, 1);
    expect(state.raids.active.map(({ number }) => number)).toEqual([3]);
  });

  it('sends each raid once', () => {
    const state = setup();
    addTarget(state);
    startRaid(state, 0);
    runTicks(state, 5);
    expect(state.raids.sent).toBe(1);
  });
});

describe('what raids head for (AC-MIS-002.3)', () => {
  const building =
    (type: BuildingType, finished = true, faction: Faction = 'blue') =>
    (state: MissionState) =>
      placeBuilding(state, type, faction, 5, 5, { finished });
  const unit = (type: UnitType) => (state: MissionState) =>
    createUnit(state, type, 'blue', 5.5, 5.5);

  it.each([
    [
      'its type of building',
      { building: 'substrateRefinery' },
      building('substrateRefinery'),
      true,
    ],
    ['another type of building', { building: 'substrateRefinery' }, building('barracks'), false],
    ['a building that still rises', { building: 'any' }, building('barracks', false), false],
    ["red's own building", { building: 'any' }, building('barracks', true, 'red'), false],
    ['any building', { building: 'any' }, building('barracks'), true],
    ['a unit, if it wants a building', { building: 'any' }, unit('mainTank'), false],
    ['its type of unit', { unit: 'harvester' }, unit('harvester'), true],
    ['another type of unit', { unit: 'harvester' }, unit('mainTank'), false],
    ['any unit', { unit: 'any' }, unit('mainTank'), true],
    ['a building, if it wants a unit', { unit: 'any' }, building('barracks'), false],
  ] as [string, RaidTarget, (state: MissionState) => { id: number }, boolean][])(
    'knows %s',
    (_, target, add, expected) => {
      const state = setup({ raidTargets: [target] });
      const { id } = add(state);
      expect(nearestRaidTarget(state)).toBe(expected ? id : null);
      tick(state);
      expect(state.raids.nextTick !== null).toBe(expected);
    },
  );

  it('is never a red unit or one that is destroyed', () => {
    const state = setup({ raidTargets: [{ unit: 'any' }] });
    createUnit(state, 'mainTank', 'red', 45.5, 12.5);
    const destroyed = createUnit(state, 'mainTank', 'blue', 30.5, 12.5);
    destroyed.health = 0;
    expect(nearestRaidTarget(state)).toBeNull();
    const alive = createUnit(state, 'mainTank', 'blue', 5.5, 12.5);
    expect(nearestRaidTarget(state)).toBe(alive.id);
  });

  it('is nothing in a scenario that says nothing: no raids come', () => {
    const state = setup({ raidTargets: [] });
    addTarget(state);
    tick(state);
    expect(state.raids.nextTick).toBeNull();
  });

  it('is the refinery in the test mission', () => {
    expect(TEST_MISSION.raidTargets).toEqual([{ building: 'substrateRefinery' }]);
  });
});

describe('where raiders come from (AC-MIS-002.2)', () => {
  it('leave the barracks (infantry) and the vehicle factory (tanks) at no cost', () => {
    const state = setup();
    addTarget(state);
    const before = { ...state.resources.red };
    const raiders = startRaid(state, 3);
    const barracks = state.buildings.find(({ type }) => type === 'barracks');
    const factory = state.buildings.find(({ type }) => type === 'vehicleFactory');
    const near = (unit: Unit, b: typeof barracks) =>
      Math.abs(unit.x - ((b?.x ?? 0) + 1)) < 3 && Math.abs(unit.y - ((b?.y ?? 0) + 1.5)) < 3;
    expect(raiders).toHaveLength(6);
    for (const unit of raiders) {
      expect(near(unit, unit.type === 'mainTank' ? factory : barracks)).toBe(true);
    }
    expect(state.resources.red).toEqual(before);
  });

  it('has no infantry if the barracks is gone', () => {
    const state = setup();
    addTarget(state);
    state.buildings = state.buildings.filter(({ type }) => type !== 'barracks');
    const raiders = startRaid(state, 3);
    expect(countOf(raiders, 'mainTank')).toBe(1);
    expect(raiders).toHaveLength(1);
    // They don't come later either.
    expect(state.raids.active[0]?.waiting).toEqual([]);
  });

  it('has no infantry if the barracks is unfinished', () => {
    const state = setup();
    addTarget(state);
    const barracks = state.buildings.find(({ type }) => type === 'barracks');
    if (barracks) barracks.finished = false;
    expect(countOf(startRaid(state, 3), 'mainTank')).toBe(1);
    expect(state.units).toHaveLength(1);
  });

  it('has no tanks if the vehicle factory is gone', () => {
    const state = setup();
    addTarget(state);
    state.buildings = state.buildings.filter(({ type }) => type !== 'vehicleFactory');
    const raiders = startRaid(state, 3);
    expect(countOf(raiders, 'mainTank')).toBe(0);
    expect(raiders).toHaveLength(5);
  });

  it('waits for a crowded exit and does not lose the unit', () => {
    const state = setup();
    addTarget(state);
    state.buildings = state.buildings.filter(({ type }) => type !== 'vehicleFactory');
    const barracks = state.buildings.find(({ type }) => type === 'barracks');
    // Crowd every tile round the barracks with units that can do it no harm.
    for (let x = 42; x <= 47; x++) {
      for (let y = 4; y <= 9; y++) {
        if (x >= 44 && x <= 45 && y >= 6 && y <= 7) continue;
        createUnit(state, 'harvester', 'blue', x + 0.5, y + 0.5);
      }
    }
    expect(barracks).toBeDefined();
    const raiders = startRaid(state, 0);
    expect(raiders).toHaveLength(0);
    expect(state.raids.active[0]?.waiting).toHaveLength(2);
    state.units = state.units.filter(({ faction }) => faction !== 'blue');
    runTicks(state, 1);
    expect(state.raids.active[0]?.waiting).toHaveLength(0);
    expect(state.raids.active[0]?.unitIds).toHaveLength(2);
  });

  it('do not come later if the target goes while they wait for a crowded exit (AC-MIS-002.6)', () => {
    const state = setup();
    const target = addTarget(state);
    for (let x = 42; x <= 47; x++) {
      for (let y = 4; y <= 9; y++) {
        if (x >= 44 && x <= 45 && y >= 6 && y <= 7) continue;
        createUnit(state, 'mobileCamp', 'blue', x + 0.5, y + 0.5);
      }
    }
    expect(startRaid(state, 0)).toHaveLength(0);
    expect(state.raids.active[0]?.waiting).toHaveLength(2);
    target.health = 0;
    tick(state);
    state.units = [];
    runTicks(state, 5);
    expect(state.units).toHaveLength(0);
    addTarget(state);
    runTicks(state, 5);
    expect(state.units).toHaveLength(0);
  });
});

/**
 * Runs ticks until `count` raids have started, and says on which tick each one that wasn't
 * out yet did. Removes the raiders, so that they don't destroy the target.
 */
function startTicks(state: MissionState, count: number): Map<number, number> {
  const starts = new Map<number, number>();
  for (let i = 0; i < secondsToTicks(2000) && state.raids.sent < count; i++) {
    const before = state.raids.sent;
    tick(state);
    if (state.raids.sent > before) starts.set(state.raids.sent, state.tick);
    state.units = [];
  }
  return starts;
}

/** The ticks on which the query says that each raid starts. */
const forecast = (state: MissionState): Map<number, number> =>
  new Map(nextRaids(state).raids.map(({ number, ticks }) => [number, state.tick + ticks]));

/** Compares what the query says now with what happens when the mission runs on. */
function expectRunToAgree(state: MissionState): void {
  const said = forecast(state);
  expect(startTicks(state, Math.max(...said.keys()))).toEqual(said);
}

describe('what raids come next (AC-APP-006.5)', () => {
  const summary = (state: MissionState) =>
    nextRaids(state).raids.map(({ number, route, units }) => ({ number, route, units }));
  const numbers = (state: MissionState) => summary(state).map(({ number }) => number);
  const { scheduled, repeating } = VALUES.raids;

  it('gives every scheduled raid that has not started, with its number, route and units', () => {
    const state = setup();
    addTarget(state);
    expect(summary(state)).toEqual(
      scheduled.map(({ units }, i) => ({ number: i + 1, route: i % 2 === 0 ? 1 : 2, units })),
    );
    startRaid(state, 0);
    expect(numbers(state)).toEqual([2, 3, 4]);
  });

  it('always gives at least three, so that the repeating raids show too', () => {
    const state = setup();
    addTarget(state);
    startRaid(state, 1);
    expect(numbers(state)).toEqual([3, 4, 5]);
    startRaid(state, 5);
    expect(summary(state)).toEqual(
      [7, 8, 9].map((number) => ({
        number,
        route: number % 2 === 0 ? 2 : 1,
        units: repeating.units,
      })),
    );
  });

  it('gives the ticks until each starts, when the target has only just appeared', () => {
    const state = setup();
    runTicks(state, 7);
    addTarget(state);
    expect(state.raids.nextTick).toBeNull();
    expectRunToAgree(state);
  });

  it('gives the ticks until each starts while the timer runs, up to the last tick', () => {
    const state = setup();
    addTarget(state);
    tick(state);
    expectRunToAgree(state);
    state.units = [];
    // Now raid 4 is the last that started. One tick before raid 5.
    state.tick = (state.raids.nextTick ?? 0) - 1;
    expect(nextRaids(state).raids[0]?.ticks).toBe(1);
    expectRunToAgree(state);
  });

  it('agrees after the timer stopped and went on (D-28.5)', () => {
    const state = setup();
    const target = addTarget(state);
    startTicks(state, 2);
    target.health = 0;
    runTicks(state, secondsToTicks(60));
    addTarget(state);
    expectRunToAgree(state);
    state.units = [];
    for (const building of state.buildings) if (building.faction === 'blue') building.health = 0;
    runTicks(state, 10);
    addTarget(state, 10);
    runTicks(state, 10);
    expectRunToAgree(state);
  });

  it('does not change the mission', () => {
    const state = setup();
    addTarget(state);
    startRaid(state, 2);
    const before = JSON.stringify(state);
    const first = nextRaids(state);
    expect(JSON.stringify(state)).toBe(before);
    const units = first.raids[0]?.units;
    if (units) units.mainTank = 99;
    expect(VALUES.raids.scheduled[3]?.units.mainTank).toBe(1);
  });

  it('is not waiting for anything while the player has a target', () => {
    const state = setup();
    addTarget(state);
    expect(nextRaids(state).waitingFor).toBeNull();
    tick(state);
    expect(nextRaids(state).waitingFor).toBeNull();
  });
});

describe('what the raid timer waits for (AC-APP-006.5)', () => {
  const targets: RaidTarget[] = [{ building: 'substrateRefinery' }];
  const waits = (state: MissionState) => nextRaids(state).raids.map(({ ticks }) => ticks);

  it('says what a target is, and gives each wait from when one enters the game', () => {
    const state = setup({ raidTargets: targets });
    runTicks(state, 3);
    expect(nextRaids(state).waitingFor).toEqual(targets);
    expect(waits(state)).toEqual(VALUES.raids.scheduled.map(({ time }) => secondsToTicks(time)));
  });

  it('gives the full wait of the raid that is next when the last target is gone', () => {
    const state = setup();
    const target = addTarget(state);
    startRaid(state, 1);
    // Destroyed, though the timer has not seen it yet.
    target.health = 0;
    expect(state.raids.nextTick).not.toBeNull();
    expect(nextRaids(state).waitingFor).not.toBeNull();
    expect(waits(state)).toEqual([150, 300, 450].map(secondsToTicks));
  });

  it('has no raids in a scenario without raid targets', () => {
    const state = setup({ raidTargets: [] });
    addTarget(state);
    tick(state);
    expect(nextRaids(state)).toEqual({ waitingFor: null, raids: [] });
  });
});

describe('what raids are on their way (AC-APP-006.5)', () => {
  it('gives the units left of each, and how many of them still wait for a free exit', () => {
    const state = setup();
    addTarget(state);
    expect(raidsOnTheWay(state)).toEqual([]);
    startRaid(state, 0);
    // Crowd every tile round the barracks, so that no more infantry get out.
    for (let x = 42; x <= 47; x++) {
      for (let y = 4; y <= 9; y++) {
        if (x >= 44 && x <= 45 && y >= 6 && y <= 7) continue;
        const taken = state.units.some((u) => Math.floor(u.x) === x && Math.floor(u.y) === y);
        if (!taken) createUnit(state, 'harvester', 'blue', x + 0.5, y + 0.5);
      }
    }
    startRaid(state, 2);
    expect(raidsOnTheWay(state)).toEqual([
      { key: 1, number: 1, route: 1, byHand: false, left: 2, waiting: 0 },
      { key: 2, number: 3, route: 1, byHand: false, left: 4, waiting: 3 },
    ]);
  });

  it('tells raids sent by hand apart from the one with the same number', () => {
    const state = setup();
    addTarget(state);
    startRaid(state, 0);
    tick(state, [
      { type: 'debugSendRaid', number: 1 },
      { type: 'debugSendRaid', number: 1 },
    ]);
    const raids = raidsOnTheWay(state);
    expect(raids.map(({ number, byHand }) => [number, byHand])).toEqual([
      [1, false],
      [1, true],
      [1, true],
    ]);
    expect(new Set(raids.map(({ key }) => key)).size).toBe(3);
    // Plain data, so a copy of the mission goes on counting (A-1.13).
    const copy = structuredClone(state);
    tick(copy, [{ type: 'debugSendRaid', number: 1 }]);
    expect(new Set(raidsOnTheWay(copy).map(({ key }) => key)).size).toBe(4);
  });
});
