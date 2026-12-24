import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { raidsOnTheWay, sendRaidFromEdge } from './raids';

/** 60 x 24 open tiles up to the edges, with neither a camp of red nor a marker. */
const ROWS = Array.from({ length: 24 }, (_, y) => (y === 12 ? 'B' : '.') + '.'.repeat(59));
const FROM = { x: 59.5, y: 4.5 };
const UNITS = { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1, scoutVehicle: 1 };

const start = (): MissionState =>
  createMission({
    scenario: { name: 'edge', map: { name: 'edge', rows: ROWS }, units: [] },
    seed: 1,
  });
const send = (state: MissionState) =>
  sendRaidFromEdge(state, {
    number: 1,
    units: UNITS,
    edge: 'east',
    from: FROM,
    targets: [{ building: 'any' }],
  });
const red = ({ units }: MissionState): Unit[] => units.filter(({ faction }) => faction === 'red');

describe('a raid from the edge of the map (AC-TUT-004.6, AC-TUT-001.6)', () => {
  it('comes in at the edge without any building of red', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    send(state);
    tick(state);
    const raiders = red(state);
    expect(raiders).toHaveLength(5);
    expect(countOf(raiders, 'scoutVehicle')).toBe(1);
    expect(countOf(raiders, 'mainTank')).toBe(1);
    expect(raiders.every(({ x }) => Math.floor(x) === 59)).toBe(true);
    runTicks(state, 5);
    expect(red(state)).toHaveLength(5);
  });

  it('heads for the building nearest to where it comes in, and then for the next', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const near = placeBuilding(state, 'fuelPlant', 'blue', 20, 12, { finished: true });
    send(state);
    tick(state);
    expect(state.raids.active[0]?.targetId).toBe(near.id);
    near.health = 0;
    runTicks(state, 2);
    expect(state.raids.active[0]?.targetId).toBe(state.buildings[0]?.id);
    const full = state.buildings[0]?.health ?? NaN;
    runTicks(state, secondsToTicks(60));
    expect(state.buildings[0]?.health ?? 0).toBeLessThan(full);
  });

  it('fights what it meets on the way (D-28.4)', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 4, { finished: true });
    const met = createUnit(state, 'harvester', 'blue', 40.5, 4.5);
    send(state);
    runTicks(state, secondsToTicks(20));
    expect(state.units).not.toContain(met);
  });

  it('waits while the player sees all of the edge, and is counted as waiting', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    const watchers = [4, 12, 20].map((y) => createUnit(state, 'scoutVehicle', 'blue', 57.5, y));
    tick(state);
    send(state);
    runTicks(state, 10);
    expect(red(state)).toEqual([]);
    expect(raidsOnTheWay(state)).toMatchObject([{ number: 1, left: 5, waiting: 5 }]);
    state.units = state.units.filter((unit) => !watchers.includes(unit as (typeof watchers)[0]));
    runTicks(state, 2);
    expect(red(state)).toHaveLength(5);
    expect(raidsOnTheWay(state)).toMatchObject([{ left: 5, waiting: 0 }]);
  });

  it('comes in sight if the player watches the edge for too long', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 5, 12, { finished: true });
    for (const y of [4, 12, 20]) createUnit(state, 'scoutVehicle', 'blue', 57.5, y);
    tick(state);
    send(state);
    const patience = secondsToTicks(VALUES.story.arrivalPatience);
    runTicks(state, patience);
    expect(red(state)).toEqual([]);
    runTicks(state, 1);
    expect(red(state)).toHaveLength(5);
  });
});
