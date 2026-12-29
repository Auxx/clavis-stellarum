import { describe, expect, it } from 'vitest';
import { missionOn } from '../testing/units';
import type { BuildingType } from '../values';
import { availability, CONSTRUCTIBLE_TYPES, constructibleOn } from './availability';
import { placeBuilding } from './building';

const OPEN = ['B..........', '...........', '..........R'];

function setUp(...owned: { type: BuildingType; finished?: boolean; faction?: 'blue' | 'red' }[]) {
  const state = missionOn(...OPEN);
  owned.forEach(({ type, finished = true, faction = 'blue' }, i) => {
    placeBuilding(state, type, faction, i * 3, 0, { finished });
  });
  return state;
}

describe('availability (AC-BLD-002.2)', () => {
  it('lists every building but the camp centre', () => {
    expect([...CONSTRUCTIBLE_TYPES].sort()).toEqual(
      [
        'fuelPlant',
        'substrateRefinery',
        'waterPump',
        'fuelRig',
        'capacitorBank',
        'barracks',
        'vehicleFactory',
        'radar',
        'gunTurret',
        'wall',
      ].sort(),
    );
  });

  it.each([
    ['fuelPlant', 'campCentre'],
    ['substrateRefinery', 'fuelPlant'],
    ['waterPump', 'fuelPlant'],
    ['fuelRig', 'fuelPlant'],
    ['barracks', 'fuelPlant'],
    ['vehicleFactory', 'substrateRefinery'],
    ['radar', 'barracks'],
    ['capacitorBank', 'vehicleFactory'],
    ['gunTurret', 'barracks'],
    ['wall', 'campCentre'],
  ] as const)('needs a %s to have a finished %s', (type, needs) => {
    expect(availability(setUp(), 'blue', type)).toEqual({ available: false, missing: needs });
    expect(availability(setUp({ type: needs }), 'blue', type)).toEqual({
      available: true,
      missing: null,
    });
  });

  it('does not count a building that is still rising', () => {
    const state = setUp({ type: 'campCentre', finished: false });
    expect(availability(state, 'blue', 'fuelPlant')).toEqual({
      available: false,
      missing: 'campCentre',
    });
  });

  it("does not count another faction's buildings", () => {
    const state = setUp({ type: 'campCentre', faction: 'red' });
    expect(availability(state, 'blue', 'fuelPlant').available).toBe(false);
    expect(availability(state, 'red', 'fuelPlant').available).toBe(true);
  });

  it('needs only the building next in line, not the whole chain', () => {
    const state = setUp({ type: 'substrateRefinery' });
    expect(availability(state, 'blue', 'vehicleFactory').available).toBe(true);
    expect(availability(state, 'blue', 'barracks').available).toBe(false);
  });
});

describe('what a map offers by itself (AC-BLD-010.2)', () => {
  it('has a fuel rig only with a deposit', () => {
    expect(constructibleOn({ fuelLeft: null })).toEqual(
      CONSTRUCTIBLE_TYPES.filter((type) => type !== 'fuelRig'),
    );
    expect(constructibleOn({ fuelLeft: 0 })).toEqual(CONSTRUCTIBLE_TYPES);
  });
});
