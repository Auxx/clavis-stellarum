import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { repairedBy } from '../units/repair';
import { isOnFreeTile } from '../testing/units';
import { type BuildingType, VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { REPAIRS } from './repairs';

/** Runs the mission with its script, as the app does. */
function run(state: MissionState, ticks: number): void {
  for (let i = 0; i < ticks; i++) tick(state, REPAIRS.script?.(state) ?? []);
}

function start(): MissionState {
  return createMission({ scenario: REPAIRS, seed: 1 });
}

const building = (state: MissionState, type: BuildingType) => {
  const found = state.buildings.find((one) => one.type === type);
  if (!found) throw new Error(`no ${type}`);
  return found;
};

describe('the repairs scenario', () => {
  it('is a development scenario, found by its name, with its units on free tiles', () => {
    expect(DEV_SCENARIOS[REPAIRS.name]).toBe(REPAIRS);
    const state = start();
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
  });

  it('has a bot at work within a second', () => {
    const state = start();
    run(state, TICK_RATE);
    const [bot] = state.units;
    expect(bot && repairedBy(state, bot)).toBe(building(state, 'waterPump'));
  });

  it("has a building of red's that a bot can take over (REQ-UNT-010)", () => {
    const state = start();
    run(state, 1);
    const barracks = state.buildings.find(({ faction }) => faction === 'red');
    const [bot] = state.units;
    if (!bot || !barracks) throw new Error('nobody there');
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: barracks.id }]);
    run(state, 40 * TICK_RATE);
    expect(barracks).toMatchObject({ faction: 'blue', health: VALUES.buildings.barracks.health });
  });

  it('leaves the barracks and the tank alone, also with a new bot (AC-UNT-008.2)', () => {
    const state = start();
    run(state, 1);
    const factory = building(state, 'vehicleFactory');
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'repairBot' },
    ]);
    run(state, 2000);
    const bots = state.units.filter(({ type }) => type === 'repairBot');
    expect(bots).toHaveLength(2);
    // Where it stands, the e2e test taps it.
    expect(bots[1]).toMatchObject({ x: 2.5, y: 5.5, travel: null, order: null });
    expect(building(state, 'barracks').health).toBe(100);
    expect(state.units.find(({ type }) => type === 'mainTank')?.health).toBe(100);
    expect(building(state, 'waterPump').health).toBe(VALUES.buildings.waterPump.health);
    expect(state.result).toBeUndefined();
  });
});
