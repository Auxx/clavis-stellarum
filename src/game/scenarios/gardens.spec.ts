import { describe, expect, it } from 'vitest';
import { distanceToBuilding, middleOf } from '../buildings/building';
import { factionFuel, turretsActive } from '../economy/fuel';
import { secondsToTicks } from '../clock';
import { createMission, tick } from '../mission';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { GARDENS } from './gardens';

describe('the scenario of the gardens (AC-WAR-013.4, 013.6, 013.9)', () => {
  const start = () => createMission({ scenario: GARDENS, seed: 1 });

  it('is in the list of play tests, with a text for each goal', () => {
    expect(DEV_SCENARIOS['gardens']).toBe(GARDENS);
    expect(Object.keys(GARDENS.goalTexts ?? {})).toEqual([
      'gardensTaken',
      'headOfficeDestroyed',
      'ruinsSearched',
    ]);
  });

  it('has two gardens and a last place, each with a clinic that works and guards beside living ones', () => {
    const state = start();
    expect(state.guardGroups.map(({ name }) => name)).toEqual(['first', 'second', 'city']);
    expect(turretsActive(factionFuel(state, 'green'))).toBe(true);
    for (const { name, x, y, alertRange, chaseLimit } of state.guardGroups) {
      expect({ alertRange, chaseLimit }).toEqual(VALUES.throughTheGardens.guards);
      const guards = state.units.filter(({ guardPost }) => guardPost?.group === name);
      expect(guards.some(({ living }) => living)).toBe(true);
      expect(guards.some(({ type }) => type === 'mainTank')).toBe(true);
      const clinics = state.buildings.filter(
        (one) =>
          one.type === 'geneClinic' &&
          Math.hypot(middleOf(one).x - x, middleOf(one).y - y) <= chaseLimit,
      );
      expect(clinics).toHaveLength(1);
    }
  });

  it('has guards with no mutation, with one and with two (AC-WAR-013.7)', () => {
    const state = start();
    const numbers = (name: string) =>
      state.units
        .filter(({ guardPost, living }) => guardPost?.group === name && living)
        .map(({ living }) => living?.mutations.length);
    expect(new Set(numbers('first'))).toEqual(new Set([0]));
    expect(new Set(numbers('second'))).toEqual(new Set([1]));
    expect(new Set(numbers('city'))).toEqual(new Set([2]));
  });

  it('starts with every unit on free ground, a camp for each garden, and nobody fighting', () => {
    const state = start();
    for (const unit of state.units) {
      expect(isOnFreeTile(state, unit), unit.type).toBe(true);
      for (const building of state.buildings) {
        expect(distanceToBuilding(building, unit)).toBeGreaterThan(0);
      }
    }
    expect(deepestOverlap(state.units)).toBe(0);
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own.filter((type) => type === 'mobileCamp')).toHaveLength(2);
    expect(own).toContain('repairBot');
    for (let i = 0; i < secondsToTicks(30); i++) tick(state);
    expect(state.result).toBeUndefined();
    expect(state.guardGroups.every(({ targetIds }) => targetIds.length === 0)).toBe(true);
  });

  it('has the guards of the first garden fall back to the second, and packs come for a camp', () => {
    const state = start();
    const clinic = state.buildings.find(({ type }) => type === 'geneClinic');
    const [first] = state.guardGroups;
    if (!clinic || !first) throw new Error('no garden');
    const living = state.units.filter(
      ({ guardPost, living }) => living && guardPost?.group === 'first',
    );
    clinic.health = 0;
    tick(state);
    expect(living.every(({ guardPost }) => guardPost?.group === 'second')).toBe(true);
    const isThere = () =>
      living.every(
        ({ x, y, guardPost, travel }) =>
          !travel && guardPost && Math.hypot(x - guardPost.x, y - guardPost.y) < 0.5,
      );
    for (let i = 0; i < secondsToTicks(90) && !isThere(); i++) tick(state);
    expect(isThere()).toBe(true);
    const camp = state.units.find(({ type }) => type === 'mobileCamp');
    if (!camp) throw new Error('no mobile camp');
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [camp.id], x: first.x, y: first.y }]);
    for (let i = 0; i < secondsToTicks(90) && camp.travel; i++) tick(state);
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    const goal = () => state.story?.goals[0]?.count?.now;
    for (let i = 0; i < secondsToTicks(60) && goal() === 0; i++) tick(state);
    expect(goal()).toBe(1);
    for (let i = 0; i <= secondsToTicks(VALUES.throughTheGardens.packs.delay); i++) tick(state);
    expect(state.packs).toHaveLength(1);
  });
});
