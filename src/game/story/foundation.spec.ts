import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { LARGE_FIELD, SMALL_FIELD } from '../map/foundation-map';
import { tileIndex } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { FOUNDATION } from '../scenarios/foundation';
import { SCENARIOS } from '../scenarios/scenario';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, isCalm, type Unit } from '../units/unit';
import { type BuildingType, CITY_BUILDING_TYPES, type CityBuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';

const { foundation, buildings: COSTS } = VALUES;
const start = () => createMission({ scenario: FOUNDATION, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const goals = ({ story }: MissionState) => story?.goals.map(({ id, done }) => [id, done]);
const current = ({ story }: MissionState) => story?.goals.filter(({ done }) => !done);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string, type?: string): Unit[] =>
  units.filter((unit) => unit.faction === faction && (!type || unit.type === type));

/** Where the tests put each building, as the top-left tile, round a camp centre at the start. */
const PLACES: Partial<Record<BuildingType, readonly (readonly [number, number])[]>> = {
  campCentre: [[7, 22]],
  fuelPlant: [
    [4, 18],
    [4, 21],
  ],
  substrateRefinery: [[12, 21]],
  waterPump: [[8, 15]],
  barracks: [[4, 25]],
  gunTurret: [
    [16, 20],
    [16, 27],
  ],
};

/** Adds a finished building at the next of its places. */
function build(state: MissionState, ...types: BuildingType[]): Building[] {
  return types.map((type) => {
    const count = state.buildings.filter((building) => building.type === type).length;
    const [x, y] = PLACES[type]?.[count] ?? [NaN, NaN];
    return placeBuilding(state, type, 'blue', x, y, { finished: true });
  });
}

/** A mission whose mobile camp has become a finished camp centre. */
function withCamp(...types: BuildingType[]): MissionState {
  const state = start();
  state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
  build(state, 'campCentre', ...types);
  return state;
}

const destroy = (units: readonly Unit[]) => units.forEach((unit) => (unit.health = 0));

/** Everything the goals ask for, with a number of fuel plants. */
const GOAL_BUILDINGS: BuildingType[] = [
  'substrateRefinery',
  'waterPump',
  'barracks',
  'gunTurret',
  'gunTurret',
];
const complete = (plants: number) =>
  withCamp(...Array<BuildingType>(plants).fill('fuelPlant'), ...GOAL_BUILDINGS);

function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

const isOfCity = (type: BuildingType): type is CityBuildingType =>
  CITY_BUILDING_TYPES.some((one) => one === type);

describe('the start of mission 3 (REQ-TUT-004)', () => {
  it('can be opened by its name', () => {
    expect(SCENARIOS['foundation']).toBe(FOUNDATION);
  });

  it('has the units, the substrate and the water of the requirement, and what can be made', () => {
    const state = start();
    expect(
      unitsOf(state, 'blue')
        .map(({ type }) => type)
        .sort(),
    ).toEqual([
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    expect(state.resources.blue).toEqual({ substrate: 1000, water: 200 });
    expect([...state.canMake.buildings].sort()).toEqual([
      'barracks',
      'fuelPlant',
      'gunTurret',
      'substrateRefinery',
      'wall',
      'waterPump',
    ]);
    expect(state.canMake.units).toEqual(['rifleInfantry', 'rocketInfantry']);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals: said, radio } = DIALOGUE.foundation;
    expect(names).toEqual(expect.arrayContaining(said.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });
});

describe('the goals of mission 3 (AC-TUT-004.1)', () => {
  it('begin with a camp centre, which counts when it is finished and not before', () => {
    const state = start();
    const [camp] = unitsOf(state, 'blue', 'mobileCamp') as [Unit];
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    expect(state.buildings.map(({ type }) => type)).toEqual(['campCentre']);
    run(state, 4.5);
    expect(goals(state)).toEqual([['campDeployed', false]]);
    run(state, 1);
    expect(goals(state)?.[0]).toEqual(['campDeployed', true]);
    expect(at(state, 'campDeployed')).not.toBeNull();
  });

  it('come one after another, with a count', () => {
    const state = withCamp();
    tick(state);
    expect(current(state)).toMatchObject([
      { id: 'plantAndRefineryBuilt', count: { now: 0, needed: 2 } },
    ]);
    build(state, 'fuelPlant');
    tick(state);
    expect(current(state)).toMatchObject([{ count: { now: 1, needed: 2 } }]);
    build(state, 'substrateRefinery');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'pumpAndBarracksBuilt' }]);
    build(state, 'waterPump', 'barracks');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'turretsBuilt', count: { now: 0, needed: 2 } }]);
    build(state, 'gunTurret');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'turretsBuilt', count: { now: 1, needed: 2 } }]);
    build(state, 'gunTurret');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'flareSurvived' }]);
  });

  it('count two of one kind only once', () => {
    const state = withCamp('fuelPlant', 'fuelPlant');
    tick(state);
    expect(current(state)).toMatchObject([
      { id: 'plantAndRefineryBuilt', count: { now: 1, needed: 2 } },
    ]);
  });

  it('take turrets built before the pump at once when their goal comes up (AC-TUT-001.4)', () => {
    const state = withCamp('fuelPlant', 'barracks', 'gunTurret', 'gunTurret', 'substrateRefinery');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'pumpAndBarracksBuilt' }]);
    build(state, 'waterPump');
    tick(state);
    expect(current(state)).toMatchObject([{ id: 'flareSurvived' }]);
  });
});

describe('a new harvester (AC-TUT-004.4)', () => {
  /** A refinery with a harvester, which is then lost. */
  function robbed(): MissionState {
    const state = withCamp('fuelPlant', 'substrateRefinery');
    const harvester = createUnit(state, 'harvester', 'blue', 14.5, 24.5);
    run(state, 5);
    expect(at(state, 'onlyHarvesterLost')).toBeNull();
    harvester.health = 0;
    tick(state);
    return state;
  }
  const harvesters = (state: MissionState) => unitsOf(state, 'blue', 'harvester');

  it('comes from the west edge after 60 seconds, out of sight, and goes to work', () => {
    const state = robbed();
    expect(at(state, 'onlyHarvesterLost')).toBe(state.tick);
    run(state, foundation.newHarvester);
    expect(harvesters(state)).toEqual([]);
    tick(state);
    const [harvester] = harvesters(state) as [Unit];
    expect(Math.floor(harvester.x)).toBe(0);
    const before = state.resources.blue.substrate;
    run(state, 90);
    expect(harvesters(state)).toEqual([harvester]);
    expect(state.resources.blue.substrate).toBeGreaterThan(before);
  });

  it('comes only once when a second one is lost in that time', () => {
    const state = robbed();
    run(state, 30);
    const second = createUnit(state, 'harvester', 'blue', 14.5, 24.5);
    run(state, 1);
    second.health = 0;
    tick(state);
    run(state, foundation.newHarvester - 1);
    expect(harvesters(state)).toEqual([]);
    run(state, 60);
    expect(harvesters(state)).toHaveLength(1);
    expect(state.arrivals).toEqual([]);
  });

  it('comes in sight when the player watches the whole edge (AC-TUT-001.6)', () => {
    const state = robbed();
    for (const y of [4, 14, 24, 34, 44]) createUnit(state, 'scoutVehicle', 'blue', 0.5, y);
    run(state, foundation.newHarvester + 1);
    expect(harvesters(state)).toEqual([]);
    expect(state.arrivals).toHaveLength(1);
    run(state, VALUES.story.arrivalPatience);
    expect(harvesters(state)).toHaveLength(1);
    expect(state.arrivals).toEqual([]);
  });

  it('comes each time, and not only for the first', () => {
    const state = robbed();
    for (let i = 0; i < 2; i++) {
      run(state, foundation.newHarvester + 1);
      expect(harvesters(state)).toHaveLength(1);
      for (const harvester of harvesters(state)) harvester.health = 0;
      tick(state);
    }
  });

  it('does not come without a refinery, or while another harvester is left', () => {
    const state = withCamp('fuelPlant');
    run(state, foundation.newHarvester + 5);
    expect(harvesters(state)).toEqual([]);
    build(state, 'substrateRefinery');
    createUnit(state, 'harvester', 'blue', 14.5, 24.5);
    run(state, foundation.newHarvester + 5);
    expect(harvesters(state)).toHaveLength(1);
  });
});

describe('the flare of mission 3 (AC-TUT-004.5)', () => {
  it('is announced when the second turret is finished', () => {
    const state = withCamp('fuelPlant', 'barracks', 'gunTurret');
    run(state, 10);
    expect(state.flare).toBeNull();
    build(state, 'gunTurret');
    tick(state);
    expect(at(state, 'firstFlareAnnounced')).toBe(state.tick);
    expect(flareStatus(state)).toEqual({
      phase: 'coming',
      seconds: VALUES.flares.warning,
      strength: 'ordinary',
    });
  });

  it('is announced 8 minutes after the camp centre without them, and only once', () => {
    const state = withCamp('fuelPlant', 'barracks');
    tick(state);
    const camp = at(state, 'campDeployed') as number;
    run(state, foundation.flareAtLatest - 1);
    expect(state.flare).toBeNull();
    runUntil(state, 'firstFlareAnnounced', 2);
    expect(state.tick - camp).toBe(secondsToTicks(8 * 60));
    build(state, 'gunTurret', 'gunTurret');
    runUntil(state, 'flareEnded', 60);
    run(state, 25);
    expect(state.flaresBegun).toBe(1);
    expect(state.flare).toBeNull();
    expect(state.waitingFlares).toBe(0);
  });

  it('does not wait for the mobile camp', () => {
    const state = start();
    run(state, foundation.flareAtLatest + 10);
    expect(state.flare).toBeNull();
    expect(state.result).toBeUndefined();
  });

  it.each([
    [1, 'turretsStopped', 'flareEndedTurretsRunning'],
    [2, 'flareEndedTurretsRunning', 'turretsStopped'],
  ] as const)('with %i fuel plants: %s (AC-TUT-004.9)', (plants, happens, not) => {
    const state = complete(plants);
    createUnit(state, 'harvester', 'blue', 14.5, 24.5);
    tick(state);
    while (flareStatus(state).phase !== 'under way') tick(state);
    // Something for a turret to fire at, in range of it only.
    const enemy = createUnit(state, 'mainTank', 'red', 21.5, 29.5);
    enemy.nextShotTick = Infinity;
    runTicks(state, 2 * TICK_RATE);
    expect(enemy.health < VALUES.units.mainTank.health).toBe(plants === 2);
    state.units = state.units.filter((unit) => unit !== enemy);
    runUntil(state, 'flareEnded', 60);
    expect(at(state, happens)).not.toBeNull();
    expect(at(state, not)).toBeNull();
    expect(goals(state)).toContainEqual(['turretsBuilt', true]);
    tick(state);
    expect(goals(state)).toContainEqual(['flareSurvived', true]);
  });

  it('says nothing about turrets to somebody who had none, also when some come later', () => {
    const state = withCamp('fuelPlant', 'barracks');
    run(state, foundation.flareAtLatest);
    runUntil(state, 'flareEnded', 60);
    build(state, 'gunTurret', 'gunTurret');
    run(state, 5);
    expect(at(state, 'turretsStopped')).toBeNull();
    expect(at(state, 'flareEndedTurretsRunning')).toBeNull();
  });
});

describe('the raid of mission 3 (AC-TUT-004.5 to 004.7)', () => {
  /** With the flare over, and nobody of blue near the way. */
  function afterFlare(): MissionState {
    const state = complete(2);
    createUnit(state, 'harvester', 'blue', 14.5, 24.5);
    tick(state);
    runUntil(state, 'flareEnded', 60);
    return state;
  }
  it('sets out 30 seconds after the flare, in two waves from the east edge', () => {
    const state = afterFlare();
    const ended = at(state, 'flareEnded') as number;
    runUntil(state, 'firstWaveSetOut', 40);
    expect(state.tick - ended).toBe(secondsToTicks(30));
    tick(state);
    const first = unitsOf(state, 'red');
    expect(first).toHaveLength(3);
    expect(countOf(first, 'rifleInfantry')).toBe(2);
    expect(countOf(first, 'scoutVehicle')).toBe(1);
    expect(first.every(({ x }) => Math.floor(x) === state.map.width - 1)).toBe(true);
    // The building nearest to the road.
    expect(state.raids.active[0]?.targetId).toBe(
      state.buildings.filter(({ type }) => type === 'gunTurret')[0]?.id,
    );
    destroy(first);

    const set = at(state, 'firstWaveSetOut') as number;
    runUntil(state, 'secondWaveSetOut', 110);
    expect(state.tick - set).toBe(secondsToTicks(100));
    tick(state);
    const second = unitsOf(state, 'red');
    expect(second).toHaveLength(5);
    expect(countOf(second, 'rifleInfantry')).toBe(2);
    expect(countOf(second, 'rocketInfantry')).toBe(2);
    expect(countOf(second, 'mainTank')).toBe(1);
  });

  it('is defeated once both waves have come and nobody is left', () => {
    const state = afterFlare();
    runUntil(state, 'firstWaveSetOut', 40);
    tick(state);
    destroy(unitsOf(state, 'red'));
    run(state, 5);
    expect(at(state, 'raidDefeated')).toBeNull();
    runUntil(state, 'secondWaveSetOut', 110);
    tick(state);
    const [last, ...others] = unitsOf(state, 'red') as [Unit, ...Unit[]];
    destroy(others);
    run(state, 1);
    expect(at(state, 'raidDefeated')).toBeNull();
    destroy([last]);
    tick(state);
    expect(at(state, 'raidDefeated')).toBe(state.tick);
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('is not defeated while a wave still waits for a place out of sight', () => {
    const state = afterFlare();
    runUntil(state, 'firstWaveSetOut', 40);
    tick(state);
    destroy(unitsOf(state, 'red'));
    run(state, 90);
    const watchers = [9, 23, 37].map((y) => createUnit(state, 'scoutVehicle', 'blue', 74.5, y));
    runUntil(state, 'secondWaveSetOut', 20);
    run(state, 5);
    expect(unitsOf(state, 'red')).toEqual([]);
    expect(at(state, 'raidDefeated')).toBeNull();
    destroy(watchers);
    run(state, 1);
    expect(unitsOf(state, 'red')).toHaveLength(5);
  });

  it('is told of when the player sees it', () => {
    const state = afterFlare();
    runUntil(state, 'firstWaveSetOut', 40);
    run(state, 1);
    expect(at(state, 'firstWaveSeen')).toBeNull();
    const [raider] = unitsOf(state, 'red') as [Unit];
    createUnit(state, 'harvester', 'blue', raider.x - 2, raider.y);
    run(state, 0.2);
    expect(at(state, 'firstWaveSeen')).not.toBeNull();
  });

  it('comes for a player without turrets too, who can still win (AC-TUT-001.5)', () => {
    const state = withCamp('fuelPlant', 'substrateRefinery');
    run(state, foundation.flareAtLatest);
    runUntil(state, 'secondWaveSetOut', 300);
    run(state, 1);
    destroy(unitsOf(state, 'red'));
    build(state, 'waterPump', 'barracks', 'gunTurret', 'gunTurret');
    run(state, 1);
    expect(at(state, 'raidDefeated')).not.toBeNull();
  });
});

describe('animals in mission 3 (REQ-WLD-005)', () => {
  /** With a harvester at the small field that nothing destroys. */
  function harvesting(): MissionState {
    const state = withCamp('fuelPlant', 'substrateRefinery');
    createUnit(state, 'harvester', 'blue', 16.5, 23.5).health = 1e6;
    return state;
  }

  it('are drawn by harvesting, and the first and the third pack are spoken of', () => {
    const state = harvesting();
    // Nobody who would fight them.
    state.units = state.units.filter(({ type }) => type === 'harvester' || type === 'slab');
    runUntil(state, 'firstPackSeen', 300);
    expect(unitsOf(state, 'wildlife', 'nipper')).toHaveLength(4);
    // They crowd round the harvester, which gets nowhere until they are gone.
    const clear = () => destroy(unitsOf(state, 'wildlife', 'nipper'));
    clear();
    for (let i = 0; i < 5000 && state.harvestPacks?.firstIds.length !== 2; i++) tick(state);
    run(state, 10);
    expect(unitsOf(state, 'wildlife', 'nipper')).toHaveLength(5);
    expect(at(state, 'thirdPackSeen')).toBeNull();
    clear();
    runUntil(state, 'thirdPackSeen', 300);
    expect(state.harvestPacks?.firstIds).toHaveLength(3);
  });

  it.each([
    ['small', SMALL_FIELD],
    ['large', LARGE_FIELD],
  ])('gather round the %s field after the raid, if it was harvested last', (_, field) => {
    const state = complete(2);
    createUnit(state, 'harvester', 'blue', 16.5, 23.5).health = 1e6;
    runUntil(state, 'secondWaveSetOut', 400);
    tick(state);
    if (state.harvestPacks) {
      state.harvestPacks.lastField = tileIndex(state.map, field.x + 1, field.y + 1);
    }
    destroy(unitsOf(state, 'red'));
    runUntil(state, 'raidDefeated', 1);
    run(state, 15);
    expect(state.result).toBeUndefined();
    const nippers = unitsOf(state, 'wildlife', 'nipper');
    expect(nippers.length).toBeGreaterThanOrEqual(6);
    expect(nippers.every(isCalm)).toBe(true);
    const middle = {
      x: field.x + field.width / 2,
      y: field.y + field.height / 2,
    };
    for (const { x, y } of nippers) {
      expect(Math.hypot(x - middle.x, y - middle.y)).toBeLessThan(8);
    }
  });
});

describe('losing mission 3 (AC-TUT-004.8)', () => {
  it('takes the mobile camp, before it is deployed', () => {
    const state = start();
    tick(state);
    expect(state.result).toBeUndefined();
    for (const camp of unitsOf(state, 'blue', 'mobileCamp')) camp.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'campLost')).toBe(state.tick);
  });

  it('takes the camp centre afterwards, whatever else is left', () => {
    const state = complete(2);
    tick(state);
    expect(state.result).toBeUndefined();
    const camp = state.buildings.find(({ type }) => type === 'campCentre');
    if (camp) camp.health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'campLost')).toBe(state.tick);
  });

  it('does not take every unit', () => {
    const state = withCamp();
    state.units = [];
    run(state, 5);
    expect(state.result).toBeUndefined();
  });
});

describe('a player who has spent everything (AC-TUT-001.5)', () => {
  const substrate = ({ resources }: MissionState) => resources.blue.substrate;
  const wait = foundation.substrateAdvance;

  it('gets what the next building costs after a while, as nothing brings in more', () => {
    const state = withCamp();
    state.resources.blue.substrate = 40;
    run(state, wait - 1);
    expect(substrate(state)).toBe(40);
    run(state, 2);
    expect(substrate(state)).toBe(COSTS.fuelPlant.substrate);
    // Spent on it, so that the refinery is next.
    tick(state, [{ type: 'construct', faction: 'blue', buildingType: 'fuelPlant', x: 4, y: 18 }]);
    expect(state.buildings.map(({ type }) => type)).toEqual(['campCentre', 'fuelPlant']);
    run(state, wait + 1);
    expect(substrate(state)).toBe(COSTS.substrateRefinery.substrate);
  });

  it('gets it again when it was spent on something else, but not sooner', () => {
    const state = withCamp('fuelPlant');
    state.resources.blue.substrate = 0;
    let given = 0;
    for (let left = secondsToTicks(5 * wait + 1); left > 0; left--) {
      tick(state);
      given += substrate(state);
      state.resources.blue.substrate = 0;
    }
    expect(given).toBeGreaterThanOrEqual(4 * COSTS.substrateRefinery.substrate);
    expect(given).toBeLessThanOrEqual(5 * COSTS.substrateRefinery.substrate);
  });

  it('gets nothing while there is enough, or while a refinery brings in more', () => {
    const state = withCamp('fuelPlant');
    run(state, wait + 1);
    expect(substrate(state)).toBe(VALUES.start.substrate);
    build(state, 'substrateRefinery');
    state.resources.blue.substrate = 0;
    run(state, wait + 1);
    expect(substrate(state)).toBe(0);
    // Once nothing is left to harvest, it doesn't.
    state.map.substrate.fill(0);
    run(state, wait + 1);
    expect(substrate(state)).toBe(COSTS.waterPump.substrate);
  });

  it('gets nothing before the camp centre, or once all is built', () => {
    const early = start();
    early.resources.blue.substrate = 0;
    run(early, wait + 1);
    expect(substrate(early)).toBe(0);
    const late = complete(1);
    tick(late);
    late.buildings = late.buildings.filter(({ type }) => type !== 'substrateRefinery');
    late.resources.blue.substrate = 0;
    run(late, wait + 1);
    expect(substrate(late)).toBe(0);
  });
});

describe('playing mission 3 with orders', () => {
  const SHADE = { x: 11, y: 11 };

  /** Deploys at once and constructs in this order, as soon as there is enough for the next. */
  function play(order: readonly BuildingType[]): MissionState {
    const state = start();
    const orders = (units: readonly Unit[]) => ({
      faction: 'blue' as const,
      unitIds: units.map(({ id }) => id),
    });
    const [camp] = unitsOf(state, 'blue', 'mobileCamp') as [Unit];
    const squads = () => unitsOf(state, 'blue').filter(({ type }) => type.endsWith('Infantry'));
    const post = { x: 15.5, y: 24.5 };
    tick(state, [
      { type: 'deploy', ...orders([camp]) },
      { type: 'move', ...orders(squads()), ...post },
    ]);
    let wanted = 'post';
    for (let left = secondsToTicks(20 * 60); left > 0 && !state.result; left--) {
      const commands: Command[] = [];
      const next = order.find(
        (type, i) =>
          state.buildings.filter((building) => building.type === type).length <
          order.slice(0, i + 1).filter((other) => other === type).length,
      );
      if (
        next &&
        next !== 'campCentre' &&
        next !== 'surveyRig' &&
        next !== 'broadcastTower' &&
        next !== 'geneClinic' &&
        next !== 'headOffice' &&
        !isOfCity(next)
      ) {
        const taken = state.buildings.filter(({ type }) => type === next).map(({ x, y }) => [x, y]);
        const place = PLACES[next]?.find(([x, y]) => !taken.some((t) => t[0] === x && t[1] === y));
        if (place) {
          const [x, y] = place;
          commands.push({ type: 'construct', faction: 'blue', buildingType: next, x, y });
        }
      }
      const barracks = state.buildings.find(({ type }) => type === 'barracks');
      if (barracks && (barracks.production?.queue.length ?? 0) === 0) {
        const unitType = state.tick % 2 ? 'rocketInfantry' : 'rifleInfantry';
        commands.push({ type: 'enqueue', faction: 'blue', buildingId: barracks.id, unitType });
      }
      const place = flareStatus(state).phase === 'none' ? 'post' : 'shade';
      if (place !== wanted || (place === 'post' && state.tick % 400 === 0)) {
        const to = place === 'post' ? post : { x: SHADE.x + 0.5, y: SHADE.y + 0.5 };
        commands.push({ type: 'move', ...orders(squads()), ...to });
        wanted = place;
      }
      tick(state, commands);
    }
    return state;
  }

  it('wins by the way that the goals show, and hears every message', () => {
    const order: BuildingType[] = [
      'fuelPlant',
      'substrateRefinery',
      'waterPump',
      'barracks',
      'fuelPlant',
      'gunTurret',
      'gunTurret',
    ];
    const state = play(order);
    expect(state.result?.outcome).toBe('won');
    const minutes = (state.result?.ticks ?? NaN) / TICK_RATE / 60;
    // Somebody who knows what comes needs less than the 12 to 18 minutes.
    expect(minutes).toBeGreaterThan(5);
    expect(minutes).toBeLessThan(12);
    const not = ['turretsStopped', 'onlyHarvesterLost', 'thirdPackSeen'];
    for (const { when, onLoss } of DIALOGUE.foundation.radio) {
      if (!onLoss && !not.includes(when)) expect(at(state, when), when).not.toBeNull();
    }
  });

  it('has the turrets stop for a player with one fuel plant', () => {
    const state = play([
      'fuelPlant',
      'substrateRefinery',
      'waterPump',
      'barracks',
      'gunTurret',
      'gunTurret',
    ]);
    expect(at(state, 'turretsStopped')).not.toBeNull();
    expect(at(state, 'raidDefeated')).not.toBeNull();
  });
});
