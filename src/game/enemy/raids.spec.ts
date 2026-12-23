import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { countOf, setup, startRaid } from '../testing/raid-setup';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { raidPlan } from './raids';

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

  it('sends nothing before the time and the units of raid 1 in the tick it comes', () => {
    const state = setup();
    state.tick = secondsToTicks(240) - 2;
    tick(state);
    expect(state.units).toHaveLength(0);
    expect(state.raids.sent).toBe(0);
    tick(state);
    expect(state.raids.sent).toBe(1);
    expect(countOf(state.units, 'rifleInfantry')).toBe(2);
    expect(state.units).toHaveLength(2);
  });

  it('sends raid 3 with its tank, and raid 5 with the repeating units', () => {
    const state = setup();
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
    const { scheduled, repeating } = VALUES.raids;
    const last = scheduled[3]?.time as number;
    const expected = [
      ...scheduled,
      { time: last + repeating.interval, units: repeating.units },
      { time: last + 2 * repeating.interval, units: repeating.units },
    ];
    expected.forEach(({ time, units }, i) => {
      state.tick = secondsToTicks(time) - 2;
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

  it('sends each raid once', () => {
    const state = setup();
    startRaid(state, 0);
    runTicks(state, 5);
    expect(state.raids.sent).toBe(1);
  });
});

describe('where raiders come from (AC-MIS-002.2)', () => {
  it('leave the barracks (infantry) and the vehicle factory (tanks) at no cost', () => {
    const state = setup();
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
    state.buildings = state.buildings.filter(({ type }) => type !== 'barracks');
    const raiders = startRaid(state, 3);
    expect(countOf(raiders, 'mainTank')).toBe(1);
    expect(raiders).toHaveLength(1);
    // They don't come later either.
    expect(state.raids.active[0]?.waiting).toEqual([]);
  });

  it('has no infantry if the barracks is unfinished', () => {
    const state = setup();
    const barracks = state.buildings.find(({ type }) => type === 'barracks');
    if (barracks) barracks.finished = false;
    expect(countOf(startRaid(state, 3), 'mainTank')).toBe(1);
    expect(state.units).toHaveLength(1);
  });

  it('has no tanks if the vehicle factory is gone', () => {
    const state = setup();
    state.buildings = state.buildings.filter(({ type }) => type !== 'vehicleFactory');
    const raiders = startRaid(state, 3);
    expect(countOf(raiders, 'mainTank')).toBe(0);
    expect(raiders).toHaveLength(5);
  });

  it('waits for a crowded exit and does not lose the unit', () => {
    const state = setup();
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
});
