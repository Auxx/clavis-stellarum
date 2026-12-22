import { describe, expect, it } from 'vitest';
import { VALUES } from '../values';
import { missingFor, refund, spend, startingResources } from './resources';

describe('startingResources', () => {
  it('gives the substrate and water from VALUES', () => {
    expect(startingResources()).toEqual(VALUES.start);
  });

  it('gives a new object each time', () => {
    const first = startingResources();
    first.water = 0;
    expect(startingResources().water).toBe(VALUES.start.water);
  });
});

describe('missingFor', () => {
  it('lists nothing when every resource covers the cost', () => {
    expect(missingFor({ substrate: 300, water: 40 }, { substrate: 300, water: 40 })).toEqual([]);
  });

  it('lists each short resource, substrate before water', () => {
    expect(missingFor({ substrate: 10, water: 10 }, { substrate: 20, water: 20 })).toEqual([
      'substrate',
      'water',
    ]);
    expect(missingFor({ substrate: 10, water: 50 }, { substrate: 20, water: 20 })).toEqual([
      'substrate',
    ]);
    expect(missingFor({ substrate: 50, water: 10 }, { substrate: 20, water: 20 })).toEqual([
      'water',
    ]);
  });

  it('ignores a resource the cost leaves out', () => {
    expect(missingFor({ substrate: 100, water: 0 }, { substrate: 100 })).toEqual([]);
    expect(missingFor({ substrate: 100, water: 0 }, VALUES.buildings.fuelPlant)).toEqual([]);
  });

  it('works with the values of a building and a unit', () => {
    const resources = { substrate: 300, water: 0 };
    expect(missingFor(resources, VALUES.buildings.fuelPlant)).toEqual([]);
    expect(missingFor(resources, VALUES.units.mainTank)).toEqual(['water']);
  });
});

describe('spend', () => {
  it('takes the full cost and returns true when nothing is missing', () => {
    const resources = { substrate: 1000, water: 200 };
    expect(spend(resources, { substrate: 200, water: 20 })).toBe(true);
    expect(resources).toEqual({ substrate: 800, water: 180 });
  });

  it('takes nothing and returns false when anything is missing', () => {
    const resources = { substrate: 1000, water: 10 };
    expect(spend(resources, { substrate: 200, water: 20 })).toBe(false);
    expect(resources).toEqual({ substrate: 1000, water: 10 });
  });

  it('can spend down to exactly zero', () => {
    const resources = { substrate: 100, water: 0 };
    expect(spend(resources, { substrate: 100 })).toBe(true);
    expect(resources).toEqual({ substrate: 0, water: 0 });
  });
});

describe('refund', () => {
  it('gives the cost back', () => {
    const resources = { substrate: 800, water: 180 };
    refund(resources, { substrate: 200, water: 20 });
    expect(resources).toEqual({ substrate: 1000, water: 200 });
  });

  it('undoes a spend', () => {
    const resources = { substrate: 1000, water: 200 };
    const cost = { substrate: 300 };
    spend(resources, cost);
    refund(resources, cost);
    expect(resources).toEqual({ substrate: 1000, water: 200 });
  });

  it('has no upper limit on storage', () => {
    const resources = { substrate: 1000, water: 200 };
    refund(resources, { substrate: 1_000_000_000, water: 1_000_000_000 });
    expect(resources).toEqual({ substrate: 1_000_001_000, water: 1_000_000_200 });
  });
});
