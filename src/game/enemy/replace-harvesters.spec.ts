import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';

const REPLACED_AFTER = secondsToTicks(VALUES.shortSupply.newHarvester);

/** Open ground with a field in the middle, a long way from `B`. */
const ROWS = Array.from({ length: 20 }, (_, y) =>
  Array.from({ length: 50 }, (_, x) => {
    if (x === 0 && y === 0) return 'B';
    if (x === 40 && y === 10) return 'R';
    return x >= 24 && x < 30 && y >= 8 && y < 12 ? 's' : '.';
  }).join(''),
);

const SCENARIO: Scenario = {
  name: 'harvesters',
  map: { name: 'harvesters', rows: ROWS },
  uncovered: true,
  opponentHarvests: { faction: 'green' },
  units: [6, 8, 10].map((dy) => ({ type: 'harvester', faction: 'green', dx: 32, dy })),
  buildings: [
    { type: 'fuelPlant', faction: 'green', dx: 44, dy: 2 },
    { type: 'substrateRefinery', faction: 'green', dx: 34, dy: 8 },
    { type: 'vehicleFactory', faction: 'green', dx: 42, dy: 12 },
  ],
};

const start = (changes: Partial<Scenario> = {}): MissionState =>
  createMission({ scenario: { ...SCENARIO, ...changes }, seed: 1 });

const harvestersOf = ({ units }: MissionState, faction: Faction = 'green'): Unit[] =>
  units.filter((unit) => unit.type === 'harvester' && unit.faction === faction);

function buildingOf(state: MissionState, type: Building['type']): Building {
  const building = state.buildings.find((one) => one.type === type);
  if (!building) throw new Error(`no ${type}`);
  return building;
}

function destroyOne(state: MissionState): void {
  (harvestersOf(state)[0] as Unit).health = 0;
}

describe('replacing the harvesters of an opponent (AC-WAR-008.4)', () => {
  it('has a new one come out of the vehicle factory after the time, at no cost, and go to work', () => {
    const state = start();
    runTicks(state, 10);
    const known = new Set(harvestersOf(state).map(({ id }) => id));
    const { water } = state.resources.green;
    destroyOne(state);
    runTicks(state, REPLACED_AFTER);
    expect(harvestersOf(state)).toHaveLength(2);
    tick(state);
    const fresh = harvestersOf(state).filter(({ id }) => !known.has(id));
    expect(fresh).toHaveLength(1);
    const [unit] = fresh as [Unit];
    const factory = buildingOf(state, 'vehicleFactory');
    expect(Math.hypot(unit.x - factory.x - 1.5, unit.y - factory.y - 1.5)).toBeLessThan(4);
    expect(state.resources.green.water).toBe(water);
    let hasUnloaded = false;
    for (let i = 0; i < secondsToTicks(120) && !hasUnloaded; i++) {
      tick(state);
      hasUnloaded = unit.harvest?.phase === 'unloading';
    }
    expect(hasUnloaded).toBe(true);
  });

  it('counts the time of each from when that one was lost', () => {
    const state = start();
    destroyOne(state);
    runTicks(state, secondsToTicks(30));
    destroyOne(state);
    runTicks(state, REPLACED_AFTER - secondsToTicks(30) + 1);
    expect(harvestersOf(state)).toHaveLength(2);
    runTicks(state, secondsToTicks(30) - 2);
    expect(harvestersOf(state)).toHaveLength(2);
    runTicks(state, 2);
    expect(harvestersOf(state)).toHaveLength(3);
  });

  it('replaces all that are lost at once, and never has more than at the start', () => {
    const state = start();
    for (const unit of harvestersOf(state)) unit.health = 0;
    let most = 0;
    for (let i = 0; i < 3 * REPLACED_AFTER; i++) {
      tick(state);
      most = Math.max(most, harvestersOf(state).length);
    }
    expect(most).toBe(3);
    expect(harvestersOf(state)).toHaveLength(3);
  });

  it('replaces the replacement too', () => {
    const state = start();
    for (let i = 0; i < 3; i++) {
      destroyOne(state);
      runTicks(state, REPLACED_AFTER);
      expect(harvestersOf(state)).toHaveLength(2);
      tick(state);
      expect(harvestersOf(state)).toHaveLength(3);
    }
  });

  it('brings none for one that came from elsewhere in the meantime', () => {
    const state = start();
    destroyOne(state);
    runTicks(state, 10);
    createUnit(state, 'harvester', 'green', 38.5, 4.5);
    runTicks(state, 2 * REPLACED_AFTER);
    expect(harvestersOf(state)).toHaveLength(3);
  });

  it.each(['vehicleFactory', 'substrateRefinery'] as const)(
    'replaces none once the %s is destroyed or hijacked, also not one that is due soon',
    (type) => {
      for (const lose of [
        (building: Building) => (building.health = 0),
        (building: Building) => (building.faction = 'blue'),
      ]) {
        const state = start();
        destroyOne(state);
        runTicks(state, REPLACED_AFTER - 5);
        lose(buildingOf(state, type));
        runTicks(state, REPLACED_AFTER + 10);
        expect(harvestersOf(state)).toHaveLength(2);
        destroyOne(state);
        runTicks(state, REPLACED_AFTER + 10);
        expect(harvestersOf(state)).toHaveLength(1);
      }
    },
  );

  it('goes on while another factory and another refinery are left', () => {
    const state = start();
    placeBuilding(state, 'vehicleFactory', 'green', 42, 6, { finished: true });
    placeBuilding(state, 'substrateRefinery', 'green', 20, 12, { finished: true });
    buildingOf(state, 'vehicleFactory').health = 0;
    buildingOf(state, 'substrateRefinery').health = 0;
    destroyOne(state);
    runTicks(state, REPLACED_AFTER + 1);
    expect(harvestersOf(state)).toHaveLength(3);
  });

  it('waits while the way out of the factory is crowded', () => {
    const state = start();
    const { x, y } = buildingOf(state, 'vehicleFactory');
    destroyOne(state);
    runTicks(state, REPLACED_AFTER - 1);
    const crowd: Unit[] = [];
    for (let dy = -1; dy <= 3; dy++) {
      for (let dx = -1; dx <= 3; dx++) {
        if (dx >= 0 && dx < 3 && dy >= 0 && dy < 3) continue;
        crowd.push(createUnit(state, 'mainTank', 'green', x + dx + 0.5, y + dy + 0.5));
      }
    }
    runTicks(state, 5);
    expect(harvestersOf(state)).toHaveLength(2);
    state.units = state.units.filter((unit) => !crowd.includes(unit));
    tick(state);
    expect(harvestersOf(state)).toHaveLength(3);
  });

  it("replaces neither the player's nor those of an opponent that the scenario doesn't name", () => {
    const state = start();
    const own = createUnit(state, 'harvester', 'blue', 5.5, 5.5);
    placeBuilding(state, 'vehicleFactory', 'blue', 2, 12, { finished: true });
    placeBuilding(state, 'substrateRefinery', 'blue', 8, 12, { finished: true });
    own.health = 0;
    runTicks(state, REPLACED_AFTER + 10);
    expect(harvestersOf(state, 'blue')).toEqual([]);

    const without = { ...SCENARIO };
    delete without.opponentHarvests;
    const other = createMission({ scenario: without, seed: 1 });
    destroyOne(other);
    runTicks(other, REPLACED_AFTER + 10);
    expect(harvestersOf(other)).toHaveLength(2);
  });

  it('refuses a scenario whose opponent has no harvester at the start', () => {
    expect(() => start({ units: [] })).toThrow(/harvester/);
  });
});
