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
import { nearestRaidTarget, raidPlan } from './raids';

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
