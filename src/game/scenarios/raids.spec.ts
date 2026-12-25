import { describe, expect, it } from 'vitest';
import { distanceToBuilding } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { buildingsOfOutpost } from '../enemy/guards';
import { nearestRaidTarget, raidsOnTheWay } from '../enemy/raids';
import { TileKind, tileAt } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { DEV_SCENARIOS } from './dev-scenarios';
import { OUTPOSTS, RAIDS } from './raids';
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

describe('the outposts scenario', () => {
  const create = () => createMission({ scenario: OUTPOSTS, seed: 1 });
  const sourcesOf = (state: MissionState, name: string) =>
    buildingsOfOutpost(state, name).filter(({ type }) => type === 'barracks');

  it('is a development scenario, found by its name, that runs at once', () => {
    expect(OUTPOSTS.name).toBe('outposts');
    expect(DEV_SCENARIOS[OUTPOSTS.name]).toBe(OUTPOSTS);
    expect(OUTPOSTS.goal).toBeUndefined();
  });

  it('has two outposts without a camp of red, each with a barracks, a turret and guards', () => {
    const state = create();
    expect(state.map.redStart).toBeNull();
    expect(state.guardGroups).toHaveLength(2);
    for (const { name } of state.guardGroups) {
      const types = buildingsOfOutpost(state, name).map(({ type }) => type);
      expect(types).toEqual(expect.arrayContaining(['barracks', 'fuelPlant', 'gunTurret']));
      const guards = state.units.filter(({ guardPost }) => guardPost?.group === name);
      expect(guards.length).toBeGreaterThanOrEqual(3);
    }
    const red = state.buildings.filter(({ faction }) => faction === 'red');
    const own = state.guardGroups.flatMap(({ name }) => buildingsOfOutpost(state, name));
    expect(own).toHaveLength(red.length);
  });

  it('gives blue two camps and a force, with everything on free ground', () => {
    const state = create();
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(2);
    expect(state.units.filter(({ faction }) => faction === 'blue').length).toBeGreaterThan(3);
    for (const unit of state.units) {
      expect(tileAt(state.map, Math.floor(unit.x), Math.floor(unit.y))).not.toBe(TileKind.Rock);
      for (const building of state.buildings) {
        expect(distanceToBuilding(building, unit)).toBeGreaterThan(0);
      }
    }
  });

  it('sends a raid from each outpost at the same time, each for another camp', () => {
    const state = create();
    const run = (ticks: number) => {
      for (let i = 0; i < ticks && raidsOnTheWay(state).length === 0; i++) {
        tick(state, OUTPOSTS.script?.(state));
      }
    };
    run(secondsToTicks(60));
    const centres = buildingsOf(state, 'blue', 'campCentre').map(({ id }) => id);
    expect(raidsOnTheWay(state)).toHaveLength(2);
    expect(state.raids.active.map(({ targetId }) => targetId).sort()).toEqual(centres.sort());
  });

  it('sends none from an outpost whose barracks is gone', () => {
    const state = create();
    const [gone] = state.guardGroups.map(({ name }) => sourcesOf(state, name));
    state.buildings = state.buildings.filter((building) => !gone?.includes(building));
    for (let i = 0; i < secondsToTicks(60) && raidsOnTheWay(state).length === 0; i++) {
      tick(state, OUTPOSTS.script?.(state));
    }
    expect(raidsOnTheWay(state)).toHaveLength(1);
  });
});
