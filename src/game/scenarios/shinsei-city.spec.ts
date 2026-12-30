import { describe, expect, it } from 'vitest';
import { radarWorks } from '../buildings/radar';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { DEV_SCENARIOS } from './dev-scenarios';
import { SHINSEI_CITY } from './shinsei-city';

describe("the scenario of Shinsei's city", () => {
  const create = () => createMission({ scenario: SHINSEI_CITY, seed: 1 });

  it('is a development scenario, found by its name, with a text for each goal', () => {
    expect(DEV_SCENARIOS['shinseiCity']).toBe(SHINSEI_CITY);
    expect(Object.keys(SHINSEI_CITY.goalTexts ?? {})).toEqual([
      'headOfficeDestroyed',
      'ruinsSearched',
    ]);
  });

  it('has a map taller than wide, as large as one of mission 9 may be (D-60.12)', () => {
    expect(create().map).toMatchObject({ width: 88, height: 128 });
  });

  it("has all the kinds of buildings of Shinsei's, and a radar for the player", () => {
    const state = create();
    const types = state.buildings.filter(({ faction }) => faction === 'green').map((b) => b.type);
    expect(new Set(types)).toEqual(
      new Set([
        'headOffice',
        'fuelPlant',
        'barracks',
        'vehicleFactory',
        'geneClinic',
        'radar',
        'gunTurret',
      ]),
    );
    expect(radarWorks(state, 'blue')).toBe(true);
  });

  it('starts with every unit on free ground', () => {
    const state = create();
    for (const unit of state.units) expect(isOnFreeTile(state, unit), unit.type).toBe(true);
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('starts in peace, so that the city can be looked at', () => {
    const state = create();
    const health = () => state.buildings.reduce((sum, building) => sum + building.health, 0);
    const before = [state.units.length, health()];
    runScenario(state, SHINSEI_CITY, 600);
    expect([state.units.length, health()]).toEqual(before);
    expect(state.result).toBeUndefined();
  });
});
