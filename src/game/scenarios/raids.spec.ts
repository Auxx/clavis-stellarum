import { describe, expect, it } from 'vitest';
import { distanceToBuilding } from '../buildings/building';
import { nearestRaidTarget, raidsOnTheWay } from '../enemy/raids';
import { TileKind, tileAt } from '../map/map-data';
import { createMission, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { DEV_SCENARIOS } from './dev-scenarios';
import { RAIDS } from './raids';
import { TEST_MISSION } from './test-mission';

describe('the raids scenario', () => {
  const create = () => createMission({ scenario: RAIDS, seed: 1 });
  const campOf = (faction: string) =>
    create().buildings.filter((building) => building.faction === faction);

  it('is a development scenario, found by its name, that runs at once', () => {
    expect(RAIDS.name).toBe('raids');
    expect(DEV_SCENARIOS[RAIDS.name]).toBe(RAIDS);
    expect(RAIDS.goal).toBeUndefined();
  });

  it("has the test mission's map and red camp", () => {
    expect(RAIDS.map).toBe(TEST_MISSION.map);
    const test = createMission({ scenario: TEST_MISSION, seed: 1 });
    const places = (buildings: typeof test.buildings) =>
      buildings.map(({ type, x, y, finished }) => ({ type, x, y, finished }));
    expect(places(campOf('red'))).toEqual(places(test.buildings));
    const red = (units: typeof test.units) =>
      units.filter((unit) => unit.faction === 'red').map(({ type, x, y }) => ({ type, x, y }));
    expect(red(create().units)).toEqual(red(test.units));
  });

  it('gives blue a finished camp with a refinery, on free ground', () => {
    const state = create();
    const camp = campOf('blue');
    expect(camp.map(({ type }) => type)).toEqual(
      expect.arrayContaining(['campCentre', 'substrateRefinery', 'fuelPlant']),
    );
    expect(camp.every(({ finished }) => finished)).toBe(true);
    for (const unit of state.units) {
      expect(tileAt(state.map, Math.floor(unit.x), Math.floor(unit.y))).not.toBe(TileKind.Rock);
      for (const building of state.buildings) {
        expect(distanceToBuilding(building, unit)).toBeGreaterThan(0);
      }
    }
  });

  it('gives the raids a target from the start', () => {
    const state = create();
    expect(nearestRaidTarget(state)).not.toBeNull();
    tick(state);
    expect(state.raids.nextTick).not.toBeNull();
  });

  it('can send a raid at once, which sets out', () => {
    const state = create();
    tick(state, [{ type: 'debugSendRaid', number: 1 }]);
    expect(raidsOnTheWay(state)).toMatchObject([{ number: 1, byHand: true, left: 2 }]);
    runTicks(state, 50);
    expect(raidsOnTheWay(state)).toMatchObject([{ left: 2, waiting: 0 }]);
  });
});
