import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { factionFuel } from '../economy/fuel';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { distance } from '../map/map-checks';
import { CAMP_MARK, HARVESTED_FIELDS, REFUGE, SHINSEI_CAMP } from '../map/short-supply-map';
import { createMission, type MissionState, tick } from '../mission';
import { canMakeInWar } from '../scenarios/encirclement';
import { SCENARIOS } from '../scenarios/scenario';
import { SHORT_SUPPLY } from '../scenarios/short-supply';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { playShortSupply } from '../testing/short-supply-player';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { CAMP_GUARDS } from './shinsei-camp';
import { guardsOfRefinery, PATROLS } from './short-supply';

const { shortSupply, encirclement, units: UNITS, buildings: COSTS } = VALUES;

const start = () => createMission({ scenario: SHORT_SUPPLY, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
/** The units of the raids that are on their way. */
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};
/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) {
    expect(countOf(units, type), type).toBe(count);
  }
}

const refineries = (state: MissionState) => buildings(state, 'green', 'substrateRefinery');
const factory = (state: MissionState) => {
  const [one] = buildings(state, 'green', 'vehicleFactory');
  if (!one) throw new Error('the vehicle factory is gone');
  return one;
};
const harvesters = (state: MissionState) =>
  state.units.filter(({ faction, type }) => faction === 'green' && type === 'harvester');

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  centre: ['campCentre', 17, 53],
  fuelPlant: ['fuelPlant', 14, 53],
  refinery: ['substrateRefinery', 13, 57],
  factory: ['vehicleFactory', 19, 58],
  barracks: ['barracks', 22, 51],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;

/** Adds finished buildings that nobody destroys. */
const build = (state: MissionState, ...places: Place[]) =>
  places.map((place) => {
    const [type, x, y] = PLACES[place];
    const building = placeBuilding(state, type, 'blue', x, y, { finished: true });
    building.health = 1e9;
    return building;
  });

/** Nobody who fights, and no turret. The player has only these buildings, or else the mobile camp. */
function withoutGuards(...places: Place[]): MissionState {
  const state = start();
  state.units = state.units.filter(
    ({ type }) => type === 'harvester' || (places.length === 0 && type === 'mobileCamp'),
  );
  destroy(buildings(state, 'green', 'gunTurret'));
  build(state, ...places);
  tick(state);
  return state;
}
const withCamp = (...places: Place[]) => withoutGuards('centre', ...places);

/** Has a repair bot of the player's take over a building. */
function hijack(state: MissionState, building: Building): void {
  const { x } = middleOf(building);
  const { height } = COSTS[building.type].size;
  const bot = createUnit(state, 'repairBot', 'blue', x, building.y + height + 0.5);
  // Only what the player sees can be hijacked.
  tick(state);
  tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: building.id }]);
  for (let left = secondsToTicks(30); left > 0 && building.faction !== 'blue'; left--) tick(state);
  expect(building.faction).toBe('blue');
}

/** Runs until some seconds after something happened, or to the tick before. */
function runTo(state: MissionState, name: string, seconds: number, ticksMore = 0): void {
  const since = at(state, name);
  if (since === null || since === undefined) throw new Error(`${name} did not happen`);
  runTicks(state, since + secondsToTicks(seconds) + ticksMore - state.tick);
}

describe('the start of Short supply (REQ-WAR-008)', () => {
  it('can be opened by its name, and has the units and what can be made (AC-WAR-005.2)', () => {
    expect(SCENARIOS['shortSupply']).toBe(SHORT_SUPPLY);
    const state = start();
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    expect(state.missionNumber).toBe(8);
    expect(state.canMake).toEqual(canMakeInWar(8));
    expect(state.canMake?.units).toContain('shieldCarrier');
    expect(state.resources.blue).toEqual(shortSupply.start);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.shortSupply;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  const [FIRST, SECOND, THIRD] = HARVESTED_FIELDS.map(guardsOfRefinery) as [string, string, string];
  it.each([
    [FIRST, [2, 0, 1, 1], 2],
    [SECOND, [2, 1, 2, 1], 3],
    [THIRD, [3, 1, 2, 2], 3],
    [PATROLS[0], [1, 0, 2, 0], 0],
    [PATROLS[1], [1, 0, 2, 0], 0],
    [CAMP_GUARDS, [3, 2, 2, 2], 2],
  ])('has the guards in values.md, %s (AC-WAR-008.2)', (group, counts, turrets) => {
    const state = start();
    const guards = state.units.filter(({ guardPost }) => guardPost?.group === group);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank'];
    expect(types.map((type) => countOf(guards, type))).toEqual(counts);
    expect(guards).toHaveLength(counts.reduce((sum, count) => sum + count, 0));
    if (PATROLS.some((name) => name === group)) return;
    const guns = buildingsOfOutpost(state, group).filter(({ type }) => type === 'gunTurret');
    expect(guns).toHaveLength(turrets);
  });

  it('has a refinery and two harvesters at each field, and the vehicle factory in the camp', () => {
    const state = start();
    expect(harvesters(state)).toHaveLength(6);
    for (const { name, refinery, field } of HARVESTED_FIELDS) {
      const types = buildingsOfOutpost(state, guardsOfRefinery({ name })).map(({ type }) => type);
      expect(types).toContain('substrateRefinery');
      const near = harvesters(state).filter(
        ({ x, y }) =>
          x > field.x + field.width && x < refinery.x && y > field.y && y < field.y + field.height,
      );
      expect(near, name).toHaveLength(2);
    }
    const camp = buildingsOfOutpost(state, CAMP_GUARDS).map(({ type }) => type);
    expect(camp).toEqual(expect.arrayContaining(['campCentre', 'barracks', 'vehicleFactory']));
    expect(factionFuel(state, 'green').efficiency).toBe(1);
  });

  it('has flares that only cut fuel (AC-WAR-008.2)', () => {
    const state = withCamp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 20.5, 50.5);
    run(state, shortSupply.firstFlare - 1);
    expect(flareStatus(state).phase).toBe('none');
    run(state, VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    expect(squad.health).toBe(UNITS.rifleInfantry.health);
  });
});

describe('the goals of Short supply (AC-WAR-008.1, 008.5, 008.8)', () => {
  it('ask for the camp, then the refineries, then the vehicle factory and the harvesters', () => {
    const state = withoutGuards();
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['refineriesLost']);
    const [first, second, third] = refineries(state).map(middleOf);
    expect(goal(state, 'refineriesLost')).toMatchObject({
      place: first,
      otherPlaces: [second, third],
      count: { now: 0, needed: 3 },
    });
    destroy(refineries(state).slice(0, 1));
    tick(state);
    expect(goal(state, 'refineriesLost')).toMatchObject({
      place: second,
      otherPlaces: [third],
      count: { now: 1, needed: 3 },
    });
    expect(at(state, 'refineryDestroyed')).not.toBeNull();
    destroy(refineries(state));
    tick(state);
    expect(current(state)).toEqual(['suppliesCut']);
    expect(at(state, 'harvestersFled')).toBe(state.tick);
    expect(at(state, 'onlyFactoryLeft')).toBeNull();
    const last = goal(state, 'suppliesCut');
    expect(last?.harvestersLeft).toBe(6);
    expect(distance(last?.place ?? CAMP_MARK, SHINSEI_CAMP)).toBeLessThan(1);

    destroy(harvesters(state).slice(1));
    tick(state);
    expect(goal(state, 'suppliesCut')?.harvestersLeft).toBe(1);
    destroy(harvesters(state));
    run(state, 1);
    expect(at(state, 'suppliesCut')).toBeNull();
    destroy([factory(state)]);
    tick(state);
    expect(at(state, 'suppliesCut')).toBe(state.tick);
    expect(at(state, 'factoryLost')).toBeNull();
    destroy(buildings(state, 'blue'));
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
    expect(at(state, 'missionLost')).toBeNull();
  });

  it('can be done with the vehicle factory first, after which the harvesters are enough', () => {
    const state = withCamp();
    destroy([factory(state)]);
    tick(state);
    expect(at(state, 'factoryLost')).toBe(state.tick);
    destroy(harvesters(state).slice(0, 2));
    run(state, shortSupply.newHarvester + 5);
    expect(harvesters(state)).toHaveLength(4);
    // Penrose doesn't promise new ones any more.
    expect(at(state, 'harvesterLost')).toBeNull();
    destroy(refineries(state));
    tick(state);
    expect(at(state, 'harvestersFled')).toBe(state.tick);
    destroy(harvesters(state));
    tick(state);
    expect(at(state, 'suppliesCut')).toBe(state.tick);
  });

  it('can be done with the harvesters first, which come back while there is a refinery', () => {
    const state = withCamp();
    destroy(harvesters(state));
    tick(state);
    expect(at(state, 'harvesterLost')).toBe(state.tick);
    run(state, shortSupply.newHarvester + 10);
    expect(harvesters(state)).toHaveLength(6);
    destroy(harvesters(state));
    tick(state);
    destroy(refineries(state));
    tick(state);
    expect(at(state, 'onlyFactoryLeft')).toBe(state.tick);
    expect(at(state, 'harvestersFled')).toBeNull();
    expect(goal(state, 'suppliesCut')?.harvestersLeft).toBe(0);
    destroy([factory(state)]);
    tick(state);
    expect(at(state, 'suppliesCut')).toBe(state.tick);
  });

  it('are all done with the last refinery when nothing else is left (AC-WAR-008.8)', () => {
    const state = withCamp();
    destroy([factory(state)]);
    destroy(harvesters(state));
    tick(state);
    destroy(refineries(state));
    tick(state);
    expect(at(state, 'refineriesLost')).toBe(state.tick);
    expect(at(state, 'suppliesCut')).toBe(state.tick);
    expect(at(state, 'harvestersFled')).toBeNull();
    expect(at(state, 'onlyFactoryLeft')).toBeNull();
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('count a refinery and a vehicle factory that are hijacked', () => {
    const state = withCamp();
    destroy(harvesters(state));
    const [first, second, third] = refineries(state) as [Building, Building, Building];
    hijack(state, second);
    expect(goal(state, 'refineriesLost')?.count?.now).toBe(1);
    expect(at(state, 'refineryHijacked')).not.toBeNull();
    expect(at(state, 'refineryDestroyed')).toBeNull();
    // One that is the player's by now may fall without a word.
    destroy([second]);
    tick(state);
    expect(goal(state, 'refineriesLost')?.count?.now).toBe(1);
    expect(at(state, 'refineryDestroyed')).toBeNull();
    hijack(state, factory(state));
    expect(at(state, 'factoryLost')).not.toBeNull();
    destroy([first, third]);
    destroy(harvesters(state));
    tick(state);
    expect(at(state, 'suppliesCut')).toBe(state.tick);
  });
});

describe('the raids (AC-WAR-008.7)', () => {
  const { firstRaid, raidInterval, raids } = shortSupply;
  /** Sends the raid of this turn, with only so many refineries left, and takes it off the map again. */
  function raidWith(state: MissionState, left: number, turn: number): Unit[] {
    runTo(state, 'campDeployed', firstRaid + turn * raidInterval, -1);
    destroy(refineries(state).slice(left));
    destroy(raiders(state));
    tick(state);
    run(state, 3);
    const units = raiders(state);
    destroy(units);
    return units;
  }

  it('come out of the camp, smaller with each refinery that is lost, and then none', () => {
    const state = withCamp();
    runTo(state, 'campDeployed', firstRaid, -1);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    const largest = raidWith(state, 3, 0);
    expect(largest.every(({ x }) => x > 90)).toBe(true);
    expectForce(largest, raids[2]);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
    expectForce(raidWith(state, 3, 1), raids[2]);
    expect(at(state, 'smallerRaidSetOut')).toBeNull();
    expectForce(raidWith(state, 2, 2), raids[1]);
    expect(at(state, 'smallerRaidSetOut')).not.toBeNull();
    expectForce(raidWith(state, 1, 3), raids[0]);
    expect(raidWith(state, 0, 4)).toEqual([]);
    const sizes = raids.map((raid) => Object.values(raid).reduce((sum, count) => sum + count, 0));
    expect(sizes).toEqual([3, 5, 8]);
  });

  it('are only called smaller after a larger one', () => {
    const state = withCamp();
    raidWith(state, 2, 0);
    raidWith(state, 2, 1);
    expect(at(state, 'smallerRaidSetOut')).toBeNull();
    raidWith(state, 1, 2);
    expect(at(state, 'smallerRaidSetOut')).not.toBeNull();
  });

  it('are called smaller too when two refineries fall between two of them', () => {
    const state = withCamp();
    raidWith(state, 3, 0);
    raidWith(state, 1, 1);
    expect(at(state, 'smallerRaidSetOut')).not.toBeNull();
  });

  it('do not set out, and are not spoken of, while the player has only a mobile camp', () => {
    const state = withCamp();
    createUnit(state, 'mobileCamp', 'blue', 9.5, 56.5);
    destroy(buildings(state, 'blue'));
    run(state, firstRaid + 5);
    expect(state.result).toBeUndefined();
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    build(state, 'centre');
    runTo(state, 'campDeployed', firstRaid + raidInterval, 60);
    expectForce(raiders(state), raids[2]);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
  });

  it('end with the barracks too', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    run(state, firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
  });
});

describe('the patrols between field and refinery (AC-WAR-008.6)', () => {
  /** What Shinsei bring in within some minutes, and which places each patrol comes by. */
  function harvest(state: MissionState) {
    state.units = state.units.filter(
      ({ faction, type }) => faction !== 'blue' || type === 'mobileCamp',
    );
    const before = state.resources.green.substrate;
    const visited = new Map(PATROLS.map((name) => [name as string, new Set<number>()]));
    for (let left = secondsToTicks(4 * 60); left > 0; left--) {
      tick(state);
      for (const { name, patrol } of state.guardGroups) {
        if (patrol) visited.get(name)?.add(patrol.next);
      }
    }
    return { broughtIn: state.resources.green.substrate - before, visited };
  }

  it('go round and round, and leave the harvesters to their work', () => {
    const state = start();
    const { broughtIn, visited } = harvest(state);
    for (const { name, patrol } of state.guardGroups) {
      if (patrol) expect(visited.get(name)?.size, name).toBe(patrol.way.length);
    }
    const alone = start();
    alone.units = alone.units.filter(
      ({ guardPost }) => !PATROLS.some((name) => name === guardPost?.group),
    );
    const without = harvest(alone).broughtIn;
    expect(without).toBeGreaterThan(4000);
    expect(broughtIn).toBeGreaterThan(without * 0.9);
  });

  it('are spoken of when one is seen, and the camp when it is', () => {
    const state = start();
    tick(state);
    expect(at(state, 'patrolSeen')).toBeNull();
    const [one] = state.units.filter(({ guardPost }) => guardPost?.group === PATROLS[0]);
    const scout = createUnit(state, 'scoutVehicle', 'blue', (one?.x ?? 0) - 4, one?.y ?? 0);
    scout.health = 1e9;
    tick(state);
    tick(state);
    expect(at(state, 'patrolSeen')).not.toBeNull();
    expect(at(state, 'campSeen')).toBeNull();
    Object.assign(scout, { x: 96.5, y: 46.5 });
    run(state, 1);
    expect(at(state, 'campSeen')).not.toBeNull();
  });
});

describe('the last harvesters (AC-WAR-008.5)', () => {
  /** The refineries are gone at this moment, wherever each harvester is. */
  function withoutRefineries(seconds: number, camp = true): MissionState {
    const state = withCamp();
    run(state, seconds);
    if (!camp) destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    destroy(refineries(state));
    tick(state);
    return state;
  }
  const away = (state: MissionState) =>
    harvesters(state).filter((one) => distance(one, REFUGE) > 8);

  it.each([
    ['at the start', 0, true],
    ['while some carry a load', 45, true],
    ['with the camp destroyed already', 45, false],
  ])('flee into the camp from everywhere and stay, %s', (_, seconds, camp) => {
    const state = withoutRefineries(seconds, camp);
    if (seconds > 0) {
      const loads = harvesters(state).map(({ harvest }) => harvest?.load ?? 0);
      expect(Math.max(...loads)).toBeGreaterThan(0);
    }
    expect(away(state)).toHaveLength(6);
    run(state, 150);
    expect(harvesters(state)).toHaveLength(6);
    expect(away(state)).toEqual([]);
    run(state, 30);
    expect(away(state)).toEqual([]);

    // And somebody of the player's gets to each of them there.
    const tanks = [0, 1, 2].map((i) => createUnit(state, 'mainTank', 'blue', 60.5 + 2 * i, 42.5));
    tanks.forEach((tank) => (tank.health = 1e9));
    const unitIds = tanks.map(({ id }) => id);
    const order = { faction: 'blue', unitIds } as const;
    tick(state, [{ type: 'move', ...order, x: REFUGE.x, y: REFUGE.y }]);
    run(state, 60);
    for (let left = secondsToTicks(120); left > 0 && harvesters(state).length > 0; left--) {
      const [next] = harvesters(state);
      const targetId = next?.id ?? 0;
      const idle = tanks.every((tank) => tank.order?.type !== 'attack');
      tick(state, idle ? [{ type: 'attack', ...order, targetId }] : []);
    }
    expect(harvesters(state)).toEqual([]);
  });

  it('can be caught on the way', () => {
    const state = withoutRefineries(30);
    const [one] = harvesters(state) as [Unit];
    run(state, 15);
    expect(distance(one, REFUGE)).toBeGreaterThan(20);
    destroy([one]);
    tick(state);
    expect(goal(state, 'suppliesCut')?.harvestersLeft).toBe(5);
    run(state, shortSupply.newHarvester + 5);
    expect(harvesters(state)).toHaveLength(5);
  });

  it('are not joined by one that the vehicle factory was about to make', () => {
    const state = withCamp();
    destroy(harvesters(state).slice(0, 1));
    tick(state);
    run(state, shortSupply.newHarvester - 1);
    expect(harvesters(state)).toHaveLength(5);
    destroy(refineries(state));
    run(state, 10);
    expect(harvesters(state)).toHaveLength(5);
  });

  it('are joined by one that has just left the vehicle factory', () => {
    const state = withCamp();
    destroy(harvesters(state).slice(0, 1));
    tick(state);
    for (let left = secondsToTicks(100); left > 0 && harvesters(state).length < 6; left--)
      tick(state);
    expect(harvesters(state)).toHaveLength(6);
    destroy(refineries(state));
    run(state, 150);
    expect(away(state)).toEqual([]);
  });
});

describe('a player who has nothing left (AC-WAR-005.1)', () => {
  /** Leaves the player without means and harvesters, and gives what they are given. */
  function given(state: MissionState) {
    destroy(state.units.filter(({ type, faction }) => type === 'harvester' && faction === 'blue'));
    run(state, 0.1);
    state.resources.blue = { substrate: 0, water: 0 };
    run(state, encirclement.advance + 1);
    return state.resources.blue;
  }

  it('is lost when no camp is left', () => {
    const state = start();
    tick(state);
    destroy(state.units.filter(({ type }) => type === 'mobileCamp'));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'missionLost')).toBe(state.tick);
  });

  it('goes on with another mobile camp', () => {
    const state = withCamp();
    createUnit(state, 'mobileCamp', 'blue', 9.5, 56.5);
    destroy(buildings(state, 'blue', 'campCentre'));
    run(state, 0.1);
    expect(at(state, 'campCentreLost')).not.toBeNull();
    expect(state.result).toBeUndefined();
  });

  it('is given what it takes to have somebody who can fight, in every goal after the first', () => {
    const state = withCamp();
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build(state, 'fuelPlant', 'refinery');
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build(state, 'barracks');
    destroy(refineries(state));
    tick(state);
    expect(current(state)).toEqual(['suppliesCut']);
    // There is no pump, so nothing else brings in water.
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);
    createUnit(state, 'rifleInfantry', 'blue', 20.5, 50.5);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
  });
});

describe('Short supply, played to its end (AC-WAR-005.1, AC-WAR-005.5)', () => {
  const minutes = secondsToTicks(60);

  it('is won by somebody who knows it, without research, boosts or hub buildings', () => {
    const seen = new Set<string>();
    const state = playShortSupply({ tanks: [3, 5, 6, 8], ticks: 20 * minutes }, ({ events }) => {
      for (const event of events) if (event.type === 'happened') seen.add(event.name);
    });
    expect(state.result?.outcome).toBe('won');
    // A script needs a good part less than a player, and this one knows where everything is.
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(7);
    expect(length).toBeLessThan(14);
    for (const name of [
      'firstPackSeen',
      'firstRaidSetOut',
      'patrolSeen',
      'refineryDestroyed',
      'harvestersFled',
      'campSeen',
    ]) {
      expect(seen, name).toContain(name);
    }
  }, 20_000);

  it('is lost by somebody who only waits', () => {
    const state = withCamp('fuelPlant', 'factory');
    buildings(state, 'blue').forEach((one) => (one.health = COSTS[one.type].health));
    run(state, 14 * 60);
    expect(state.result?.outcome).toBe('lost');
  }, 20_000);
});
