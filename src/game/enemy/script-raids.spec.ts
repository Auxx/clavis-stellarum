import { describe, expect, it } from 'vitest';
import { type Building, distanceToBuilding, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { addGuardGroup } from '../testing/guards';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, type RaidForce, VALUES } from '../values';
import { changeSides } from '../vision';
import { raidsOnTheWay, type ScriptRaid, sendRaidFromEdge, sendRaidFromOutpost } from './raids';

/** 60 x 40 open tiles, with neither a camp of red nor a marker. */
const ROWS = Array.from({ length: 40 }, (_, y) => (y === 20 ? 'B' : '.') + '.'.repeat(59));
const NORTH = { x: 50.5, y: 8.5 };
const SOUTH = { x: 50.5, y: 32.5 };
const SQUADS: RaidForce = { rifleInfantry: 2, rocketInfantry: 1, mainTank: 0 };
const ALL: RaidForce = { rifleInfantry: 1, rocketInfantry: 1, mainTank: 1, scoutVehicle: 1 };

const build = (state: MissionState, type: BuildingType, x: number, y: number): Building =>
  placeBuilding(state, type, x > 30 ? 'red' : 'blue', x, y, { finished: true });
const red = ({ units }: MissionState): Unit[] => units.filter(({ faction }) => faction === 'red');

/** Two outposts of red in the east, one with both kinds of source and one with barracks only. */
function outposts({ covered = false } = {}) {
  const state = createMission({
    scenario: {
      name: 'outposts',
      map: { name: 'outposts', rows: ROWS },
      units: [],
      uncovered: !covered,
    },
    seed: 1,
  });
  addGuardGroup(state, 'north', NORTH);
  addGuardGroup(state, 'south', SOUTH);
  return {
    state,
    northBarracks: build(state, 'barracks', 49, 5),
    northFactory: build(state, 'vehicleFactory', 49, 10),
    southBarracks: build(state, 'barracks', 49, 31),
  };
}

/** The player's two camps in the west, level with the outposts. */
function camps(state: MissionState) {
  return {
    north: build(state, 'campCentre', 6, 7),
    northPlant: build(state, 'fuelPlant', 3, 7),
    south: build(state, 'campCentre', 6, 31),
    // Nearer to both outposts than anything of the camp in the north.
    southPlant: build(state, 'fuelPlant', 12, 29),
  };
}

const send = (state: MissionState, outpost: string, raid: Partial<ScriptRaid> = {}) =>
  sendRaidFromOutpost(state, {
    number: 1,
    units: SQUADS,
    outpost,
    at: { x: 50, y: 20 },
    targets: [{ building: 'any' }],
    ...raid,
  });

describe("a raid from an outpost's buildings (AC-MIS-002.2)", () => {
  it('comes out of the buildings of that outpost', () => {
    const { state, northBarracks, southBarracks } = outposts();
    camps(state);
    send(state, 'south');
    tick(state);
    expect(red(state)).toHaveLength(3);
    for (const unit of red(state)) expect(distanceToBuilding(southBarracks, unit)).toBeLessThan(2);
    send(state, 'north');
    tick(state);
    const later = red(state).slice(3);
    expect(later).toHaveLength(3);
    for (const unit of later) expect(distanceToBuilding(northBarracks, unit)).toBeLessThan(2);
  });

  it('has its vehicles from the factory, and none from that of the other outpost', () => {
    const { state, northFactory } = outposts();
    camps(state);
    send(state, 'north', { units: ALL });
    tick(state);
    const vehicles = red(state).filter(
      ({ type }) => type === 'mainTank' || type === 'scoutVehicle',
    );
    expect(red(state)).toHaveLength(4);
    expect(vehicles).toHaveLength(2);
    for (const unit of vehicles) expect(distanceToBuilding(northFactory, unit)).toBeLessThan(2);
    state.units = [];
    send(state, 'south', { units: ALL });
    runTicks(state, 5);
    expect(red(state)).toHaveLength(2);
    expect(countOf(red(state), 'mainTank') + countOf(red(state), 'scoutVehicle')).toBe(0);
  });

  it.each([
    [
      'destroyed',
      ({ state, southBarracks }: ReturnType<typeof outposts>) => {
        state.buildings = state.buildings.filter((building) => building !== southBarracks);
      },
    ],
    [
      'hijacked',
      ({ state, southBarracks }: ReturnType<typeof outposts>) => {
        changeSides(state, southBarracks, 'blue');
      },
    ],
    [
      'unfinished',
      ({ southBarracks }: ReturnType<typeof outposts>) => {
        southBarracks.finished = false;
      },
    ],
  ])("doesn't come when its building is %s, although the other outpost stands", (_, change) => {
    const all = outposts();
    const { state } = all;
    camps(state);
    tick(state);
    change(all);
    send(state, 'south');
    runTicks(state, 5);
    expect(red(state)).toEqual([]);
    expect(raidsOnTheWay(state)).toEqual([]);
  });

  it('follows a unit that is none of its targets, and then goes for the target nearest to where that was at first', () => {
    const { state } = outposts();
    const { south } = camps(state);
    const group = createUnit(state, 'workers', 'blue', 30.5, 20.5);
    // Nearest to where the group is when they are sent.
    const mast = build(state, 'fuelPlant', 28, 20);
    send(state, 'south', { at: group });
    tick(state);
    const [raid] = state.raids.active;
    expect(raid?.targetId).toBe(group.id);
    expect(red(state)).toHaveLength(3);
    // Beside the camp in the north, which would be the nearest from here.
    Object.assign(group, { x: 11.5, y: 8.5 });
    runTicks(state, secondsToTicks(5));
    expect(raid?.targetId).toBe(group.id);
    state.units = state.units.filter((unit) => unit !== group);
    tick(state);
    expect(raid?.targetId).toBe(mast.id);
    expect(raid?.targetId).not.toBe(south.id);
  });

  it('is not held up by a crowded exit at the other outpost', () => {
    const { state, northBarracks } = outposts();
    camps(state);
    for (let x = 46; x <= 53; x++) {
      for (let y = 2; y <= 9; y++) {
        if (distanceToBuilding(northBarracks, { x: x + 0.5, y: y + 0.5 }) === 0) continue;
        createUnit(state, 'harvester', 'blue', x + 0.5, y + 0.5);
      }
    }
    send(state, 'north');
    send(state, 'south');
    tick(state);
    expect(raidsOnTheWay(state)).toMatchObject([
      { left: 3, waiting: 3 },
      { left: 3, waiting: 0 },
    ]);
  });

  it('fails for an outpost that there is not', () => {
    const { state } = outposts();
    expect(() => send(state, 'west')).toThrow(/west/);
  });

  it('needs no camp of red on the map', () => {
    const { state } = outposts();
    expect(state.map.redStart).toBeNull();
    camps(state);
    send(state, 'south');
    expect(() => runTicks(state, 20)).not.toThrow();
  });
});

describe('what a raid from a script heads for (AC-MIS-002.3, AC-ENC-002.7)', () => {
  it('is one of two camps each, for two raids at the same time', () => {
    // Covered, or the player would watch the edge and nobody would come in there.
    const { state } = outposts({ covered: true });
    const { north, northPlant, south, southPlant } = camps(state);
    // Each raid crosses over to the camp that is farther away.
    send(state, 'south', { units: { ...SQUADS, rocketInfantry: 3 }, at: north });
    sendRaidFromEdge(state, {
      number: 2,
      units: { ...SQUADS, rocketInfantry: 3 },
      edge: 'north',
      at: south,
      targets: [{ building: 'any' }],
    });
    tick(state);
    expect(state.raids.active.map(({ targetId }) => targetId)).toEqual([north.id, south.id]);
    const raiders = red(state).map(({ id }) => id);
    expect(raiders).toHaveLength(10);
    // So that whoever passes the plants doesn't stop there for long.
    northPlant.health = southPlant.health = 1;
    runTicks(state, secondsToTicks(60));
    expect(north.health).toBeLessThan(VALUES.buildings.campCentre.health);
    expect(south.health).toBeLessThan(VALUES.buildings.campCentre.health);
  });

  it('is the target nearest to where the building stood that fell on the way', () => {
    const { state } = outposts();
    const { north, northPlant } = camps(state);
    send(state, 'south', { at: north });
    runTicks(state, 5);
    expect(state.raids.active[0]?.targetId).toBe(north.id);
    north.health = 0;
    runTicks(state, 2);
    expect(state.raids.active[0]?.targetId).toBe(northPlant.id);
  });

  it('is the next one too when the building falls before anyone is out', () => {
    const { state } = outposts();
    const { north, northPlant } = camps(state);
    send(state, 'south', { at: north });
    north.health = 0;
    runTicks(state, 2);
    expect(red(state)).toHaveLength(3);
    expect(state.raids.active[0]?.targetId).toBe(northPlant.id);
  });

  it('can be a single building and nothing after it', () => {
    const { state } = outposts();
    const { southPlant } = camps(state);
    send(state, 'north', { at: southPlant, targets: [] });
    runTicks(state, 5);
    expect(red(state)).toHaveLength(3);
    expect(state.raids.active[0]?.targetId).toBe(southPlant.id);
    southPlant.health = 0;
    runTicks(state, 2);
    expect(state.raids.active[0]?.targetId).toBeNull();
    for (const unit of red(state)) expect(unit.travel).toBeNull();
  });

  it('does not come when its only building falls before anyone is out', () => {
    const { state } = outposts();
    const { southPlant } = camps(state);
    send(state, 'north', { at: southPlant, targets: [] });
    southPlant.health = 0;
    runTicks(state, 3);
    expect(red(state)).toEqual([]);
    expect(raidsOnTheWay(state)).toEqual([]);
  });

  it('can be a building that is still rising', () => {
    const { state } = outposts();
    const { north } = camps(state);
    north.finished = false;
    send(state, 'south', { at: north });
    runTicks(state, 5);
    expect(red(state)).toHaveLength(3);
    expect(state.raids.active[0]?.targetId).toBe(north.id);
  });

  it('is what is nearest to a place, and then the next nearest to it', () => {
    const { state } = outposts();
    const { north, northPlant } = camps(state);
    send(state, 'south', { at: { x: 9.5, y: 8.5 } });
    tick(state);
    expect(state.raids.active[0]?.targetId).toBe(north.id);
    north.health = 0;
    runTicks(state, 2);
    expect(state.raids.active[0]?.targetId).toBe(northPlant.id);
  });
});
