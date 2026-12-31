import { describe, expect, it } from 'vitest';
import { isInShelter, SHELTER_KINDS } from '../map/map-data';
import { createMission } from '../mission';
import { applyCommands } from '../commands';
import { runTicks } from '../testing/run-ticks';
import { isOnFreeTile, runUntilStill } from '../testing/units';
import { flareStatus } from '../economy/flares';
import { secondsToTicks } from '../clock';
import { isShowpiece } from '../units/unit-traits';
import { UNIT_TYPES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { SHELTER } from './shelter';

const start = () => createMission({ scenario: SHELTER, seed: 1 });

describe('the shelter scenario', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[SHELTER.name]).toBe(SHELTER);
  });

  it('has every kind of object that throws a shade', () => {
    const kinds = new Set(start().map.objects.map(({ kind }) => kind));
    expect([...kinds].sort()).toEqual([...SHELTER_KINDS].sort());
  });

  it('has every unit type inside and outside the shade, on free tiles', () => {
    const state = start();
    const typesWhere = (inside: boolean) =>
      state.units.filter((unit) => isInShelter(state.map, unit) === inside).map(({ type }) => type);
    expect(typesWhere(true).sort()).toEqual([...UNIT_TYPES].sort());
    // A side can have only one showpiece.
    const several = UNIT_TYPES.filter((type) => !isShowpiece(type));
    expect(typesWhere(false).sort()).toEqual(several.sort());
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
  });

  it('lets a unit walk into the shade (AC-MAP-004.2)', () => {
    const state = start();
    const outside = state.units.filter((unit) => !isInShelter(state.map, unit));
    const walker = outside.find(({ type }) => type === 'rifleInfantry');
    if (!walker) throw new Error('no squad in the open');
    // Without a mobile camp the mission would be lost.
    state.units = outside.filter((unit) => unit === walker || unit.type === 'mobileCamp');
    const { x, y } = state.map.objects[0] ?? { x: 0, y: 0 };
    const order = { type: 'move', faction: 'blue', unitIds: [walker.id] } as const;
    applyCommands(state, [{ ...order, x: x + 2.5, y: y + 2.5 }]);
    runUntilStill(state, 1000);
    expect(isInShelter(state.map, walker)).toBe(true);
  });

  it('has a flare that hurts units, announced after 5 seconds', () => {
    const state = start();
    expect(state.flaresHurtUnits).toBe(true);
    SHELTER.script?.(state);
    expect(state.flare?.startTick).toBe(secondsToTicks(25));
    runTicks(state, secondsToTicks(5) - 1);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
    runTicks(state, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 20, strength: 'ordinary' });
  });
});
