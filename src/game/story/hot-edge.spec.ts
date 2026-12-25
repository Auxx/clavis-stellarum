import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { EAST_SITE, NORTH_SHELTER, OUTPOST, WEST_CAMP } from '../map/hot-edge-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { DEV_SCENARIOS } from '../scenarios/dev-scenarios';
import { HOT_EDGE, HOT_EDGE_HARDER } from '../scenarios/hot-edge';
import { type Scenario, SCENARIOS } from '../scenarios/scenario';
import { playHotEdge } from '../testing/hot-edge-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Point, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { OUTPOST_GUARDS, SHELTER_GUARDS } from './hot-edge';

const { hotEdge, encirclement, buildings: COSTS, units: UNITS } = VALUES;
const VERSIONS: [string, Scenario][] = [
  ['normal', HOT_EDGE],
  ['harder', HOT_EDGE_HARDER],
];

const start = (scenario = HOT_EDGE) => createMission({ scenario, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string, type?: string): Unit[] =>
  units.filter((unit) => unit.faction === faction && (!type || unit.type === type));
const mobileCamps = (state: MissionState) => unitsOf(state, 'blue', 'mobileCamp');
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));

function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  westCentre: ['campCentre', 8, 21],
  eastCentre: ['campCentre', 92, 21],
  fuelPlant: ['fuelPlant', 4, 20],
  refinery: ['substrateRefinery', 13, 20],
  pump: ['waterPump', 12, 27],
  barracks: ['barracks', 4, 24],
  factory: ['vehicleFactory', 13, 23],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;

/** Adds finished buildings. */
const build = (state: MissionState, ...places: Place[]): Building[] =>
  places.map((place) => {
    const [type, x, y] = PLACES[place];
    return placeBuilding(state, type, 'blue', x, y, { finished: true });
  });

/** A mission without the units of the start, with these buildings, and without red unless asked for. */
function withCamp(places: Place[], scenario = HOT_EDGE): MissionState {
  const state = start(scenario);
  state.units = state.units.filter(({ faction }) => faction !== 'blue');
  build(state, 'westCentre', ...places);
  return state;
}
const ALL_FIRST: Place[] = ['fuelPlant', 'refinery', 'pump', 'barracks', 'factory'];

/** The second camp is on its way: goal 3. */
function onTheWay(scenario = HOT_EDGE): MissionState {
  const state = withCamp(ALL_FIRST, scenario);
  createUnit(state, 'harvester', 'blue', 16.5, 24.5);
  runUntil(state, 'secondCampSent', 1);
  run(state, 5);
  expect(mobileCamps(state)).toHaveLength(1);
  return state;
}

/** Both camps stand: goal 5, before the raid. */
function bothCamps(scenario = HOT_EDGE): MissionState {
  const state = onTheWay(scenario);
  state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
  build(state, 'eastCentre');
  tick(state);
  tick(state);
  expect(current(state)).toEqual(['raidDefeated']);
  return state;
}

/** Both waves have come in from the edge. */
function raided(scenario = HOT_EDGE): MissionState {
  const state = bothCamps(scenario);
  runUntil(state, 'firstWaveSetOut', hotEdge.raidDelay + 1);
  run(state, 2);
  return state;
}
const raiders = (state: MissionState) =>
  state.raids.active.map(({ unitIds }) => state.units.filter(({ id }) => unitIds.includes(id)));

const put = (unit: Unit, { x, y }: Point) =>
  Object.assign(unit, { x, y, prevX: x, prevY: y, hold: { x, y }, travel: null });

describe('the start of The hot edge (REQ-ENC-002)', () => {
  it('can be opened by its name, and so can the harder version', () => {
    for (const scenarios of [SCENARIOS, DEV_SCENARIOS]) {
      expect(scenarios['hotEdge']).toBe(HOT_EDGE);
      expect(scenarios['hotEdgeHarder']).toBe(HOT_EDGE_HARDER);
    }
  });

  it.each(VERSIONS)('has the units and what can be made in the %s version', (_, scenario) => {
    const state = start(scenario);
    expect(
      unitsOf(state, 'blue')
        .map(({ type }) => type)
        .sort(),
    ).toEqual(['mobileCamp', 'rifleInfantry', 'rifleInfantry', 'rocketInfantry', 'scoutVehicle']);
    expect([...state.canMake.buildings].sort()).toEqual([
      'barracks',
      'fuelPlant',
      'gunTurret',
      'substrateRefinery',
      'vehicleFactory',
      'wall',
      'waterPump',
    ]);
    expect([...state.canMake.units].sort()).toEqual([
      'arcBot',
      'harvester',
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.hotEdge;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });
});

describe('the goals (AC-ENC-002.1)', () => {
  it('come one after another, up to the raid', () => {
    const state = start();
    const [camp] = mobileCamps(state) as [Unit];
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    expect(current(state)).toEqual(['campDeployed']);
    runUntil(state, 'campDeployed', 6);
    tick(state);
    expect(state.story?.goals[1]).toMatchObject({
      id: 'barracksAndFactoryBuilt',
      count: { now: 0, needed: 2 },
    });
    build(state, 'fuelPlant', 'barracks');
    tick(state);
    expect(state.story?.goals[1]).toMatchObject({ count: { now: 1, needed: 2 } });
    build(state, 'factory');
    tick(state);
    expect(current(state)).toEqual(['siteReached']);
  });

  it('mark the east site while the camp has to go there (AC-ENC-002.6)', () => {
    const state = onTheWay();
    const placeOf = () => state.story?.goals.find(({ done }) => !done)?.place;
    expect(placeOf()).toMatchObject(EAST_SITE);
    put((mobileCamps(state) as [Unit])[0], EAST_SITE);
    run(state, 0.1);
    expect(current(state)).toEqual(['secondCampDeployed']);
    expect(placeOf()).toMatchObject(EAST_SITE);
  });
});

describe('the second camp (AC-ENC-002.2)', () => {
  it('comes in from the west when goal 2 is done, and stops at the first camp', () => {
    const state = withCamp(['fuelPlant', 'refinery', 'barracks']);
    run(state, 5);
    expect(mobileCamps(state)).toEqual([]);
    build(state, 'factory');
    tick(state);
    tick(state);
    const [camp] = mobileCamps(state) as [Unit];
    expect(Math.floor(camp.x)).toBe(0);
    run(state, 40);
    expect(distance(camp, WEST_CAMP)).toBeLessThan(5);
    expect(mobileCamps(state)).toEqual([camp]);
  });

  it('can be any mobile camp, which reaches the site, deploys and counts', () => {
    const state = onTheWay();
    const made = createUnit(state, 'mobileCamp', 'blue', EAST_SITE.x - 8, EAST_SITE.y);
    tick(state);
    expect(current(state)).toEqual(['siteReached']);
    const orders = { faction: 'blue', unitIds: [made.id] } as const;
    tick(state, [{ type: 'move', ...orders, ...EAST_SITE }]);
    runUntil(state, 'siteReached', 20);
    run(state, 10);
    tick(state, [{ type: 'deploy', ...orders }]);
    runUntil(state, 'secondCampDeployed', 10);
    expect(mobileCamps(state)).toHaveLength(1);
  });

  it('counts when it has deployed at the site before its goal comes up (AC-TUT-001.4)', () => {
    const state = withCamp(['fuelPlant', 'refinery', 'barracks', 'eastCentre']);
    run(state, 1);
    expect(current(state)).toEqual(['barracksAndFactoryBuilt']);
    build(state, 'factory');
    run(state, 0.2);
    expect(current(state)).toEqual(['raidDefeated']);
  });

  it('does not count where it deploys far from the site', () => {
    const state = onTheWay();
    placeBuilding(state, 'campCentre', 'blue', 78, 24, { finished: true });
    run(state, 1);
    expect(current(state)).toEqual(['siteReached']);
  });

  it('can be made again when it is lost, and that is spoken of', () => {
    const state = onTheWay();
    state.resources.blue = { substrate: 5000, water: 1000 };
    destroy(mobileCamps(state));
    tick(state);
    expect(at(state, 'secondCampLost')).toBe(state.tick);
    expect(state.result).toBeUndefined();
    const factory = state.buildings.find(({ type }) => type === 'vehicleFactory') as Building;
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'mobileCamp' },
    ]);
    run(state, 180);
    expect(mobileCamps(state)).toHaveLength(1);
    expect(current(state)).toEqual(['siteReached']);
  });

  it('is not spoken of as lost while a camp centre is rising at the site', () => {
    const state = onTheWay();
    placeBuilding(state, 'campCentre', 'blue', 92, 21, { finished: false });
    destroy(mobileCamps(state));
    run(state, 1);
    expect(at(state, 'secondCampLost')).toBeNull();
  });

  it('is not lost while another one is left', () => {
    const state = onTheWay();
    const spare = createUnit(state, 'mobileCamp', 'blue', 12.5, 30.5);
    destroy(mobileCamps(state).filter((camp) => camp !== spare));
    run(state, 0.5);
    expect(at(state, 'secondCampLost')).toBeNull();
  });
});

describe('the flares on the way (AC-ENC-002.4)', () => {
  it('come every 90 seconds while goal 3 lasts, and stop with it', () => {
    const state = onTheWay();
    const sent = at(state, 'secondCampSent') as number;
    const begun: number[] = [];
    const watch = (seconds: number) => {
      for (let left = secondsToTicks(seconds); left > 0; left--) {
        const before = flareStatus(state).phase;
        tick(state);
        if (before === 'none' && flareStatus(state).phase === 'coming') begun.push(state.tick);
      }
    };
    watch(hotEdge.firstFlare + 2.5 * hotEdge.flareInterval);
    const first = sent + secondsToTicks(hotEdge.firstFlare);
    const interval = secondsToTicks(hotEdge.flareInterval);
    expect(begun).toEqual([first, first + interval, first + 2 * interval]);

    put((mobileCamps(state) as [Unit])[0], EAST_SITE);
    watch(300);
    expect(at(state, 'siteReached')).not.toBeNull();
    expect(begun).toHaveLength(3);
    expect(flareStatus(state).phase).toBe('none');
  });

  it('do not come before the second camp', () => {
    const state = withCamp(['fuelPlant', 'refinery', 'barracks']);
    run(state, 200);
    expect(state.flaresBegun).toBe(0);
  });

  it('hurt the escort in the open, but neither the mobile camp nor who is in the shade', () => {
    const state = onTheWay();
    const [camp] = mobileCamps(state) as [Unit];
    const open = createUnit(state, 'rifleInfantry', 'blue', 24.5, 15.5);
    const { x, y } = NORTH_SHELTER;
    const shaded = createUnit(state, 'rifleInfantry', 'blue', x + 0.5, y + 0.5);
    runUntil(state, 'firstFlareEnded', 120);
    expect(at(state, 'firstFlareStartedUnitInOpen')).not.toBeNull();
    expect(open.health).toBeLessThan(UNITS.rifleInfantry.health);
    expect(shaded.health).toBe(UNITS.rifleInfantry.health);
    expect(camp.health).toBe(UNITS.mobileCamp.health);
  });
});

describe('the outpost (AC-ENC-002.5)', () => {
  it.each(VERSIONS)('has every building with its guards, in the %s version', (_, scenario) => {
    const state = start(scenario);
    for (const building of state.buildings) {
      const near = state.guardGroups.filter(
        (group) => distance(middleOf(building), group) <= group.chaseLimit,
      );
      expect(near, `${building.type} at ${building.x}, ${building.y}`).not.toHaveLength(0);
    }
    expect(buildingsOfOutpost(state, OUTPOST_GUARDS).map(({ type }) => type)).toEqual([
      'barracks',
      'fuelPlant',
      'fuelPlant',
      'gunTurret',
    ]);
  });

  it('is passed without a fight by the way round it, also by the slow mobile camp', () => {
    const state = onTheWay();
    const orders = { faction: 'blue', unitIds: mobileCamps(state).map(({ id }) => id) } as const;
    const walk = (to: Point): Command => ({ type: 'move', ...orders, x: to.x, y: to.y });
    tick(state, [walk({ x: NORTH_SHELTER.x + 0.5, y: NORTH_SHELTER.y + 0.5 })]);
    for (let i = 0; i < 6000 && mobileCamps(state).some(({ travel }) => travel); i++) tick(state);
    tick(state, [walk({ x: 76.5, y: 12.5 })]);
    for (let i = 0; i < 6000 && mobileCamps(state).some(({ travel }) => travel); i++) tick(state);
    tick(state, [walk(EAST_SITE)]);
    runUntil(state, 'siteReached', 200);
    expect(at(state, 'outpostFought')).toBeNull();
    expect((mobileCamps(state) as [Unit])[0].health).toBe(UNITS.mobileCamp.health);
  });

  it('has guards that go for whom they see, and stay near it', () => {
    const state = onTheWay();
    const guards = state.units.filter(({ guardPost }) => guardPost?.group === OUTPOST_GUARDS);
    const posts = guards.map(({ x, y }) => ({ x, y }));
    const bait = createUnit(state, 'mainTank', 'blue', OUTPOST.x - 8, OUTPOST.y);
    bait.health = 1e6;
    run(state, 3);
    expect(at(state, 'outpostSeen')).not.toBeNull();
    expect(at(state, 'outpostFought')).not.toBeNull();
    tick(state, [
      { type: 'move', faction: 'blue', unitIds: [bait.id], x: WEST_CAMP.x, y: WEST_CAMP.y + 6 },
    ]);
    for (let i = 0; i < secondsToTicks(60); i++) {
      tick(state);
      for (const guard of guards) {
        // They turn round once they are past the limit.
        expect(distance(guard, OUTPOST)).toBeLessThan(hotEdge.outpost.chaseLimit + 1.5);
      }
    }
    guards.forEach((guard, i) => expect(distance(guard, posts[i] as Point)).toBeLessThan(1.5));
  });

  it('is quiet once its guards are gone', () => {
    const state = onTheWay();
    expect(at(state, 'outpostGuardsDestroyed')).toBeNull();
    destroy(state.units.filter(({ guardPost }) => guardPost));
    tick(state);
    expect(at(state, 'outpostGuardsDestroyed')).toBe(state.tick);
  });
});

describe('the raid (AC-ENC-002.7)', () => {
  it.each([
    ['normal', HOT_EDGE, hotEdge.wave],
    ['harder', HOT_EDGE_HARDER, hotEdge.harderWave],
  ] as const)('sends a wave to each camp after 120 seconds, %s', (_, scenario, wave) => {
    const state = bothCamps(scenario);
    const stood = at(state, 'secondCampDeployed') as number;
    runUntil(state, 'firstWaveSetOut', hotEdge.raidDelay + 1);
    expect(state.tick - stood).toBe(secondsToTicks(120));
    run(state, 2);
    const waves = raiders(state);
    expect(waves).toHaveLength(2);
    for (const units of waves) {
      for (const [type, count] of Object.entries(wave)) expect(countOf(units, type)).toBe(count);
    }
    // Each goes for a building of its own camp.
    const targets = state.raids.active.map(
      ({ targetId }) => state.buildings.find(({ id }) => id === targetId)?.x,
    );
    expect(targets[0]).toBeLessThan(30);
    expect(targets[1]).toBeGreaterThan(80);
  });

  it('is defeated when both waves are gone, and not before', () => {
    const state = raided();
    const [west, east] = raiders(state) as [Unit[], Unit[]];
    destroy(west);
    run(state, 1);
    expect(at(state, 'raidDefeated')).toBeNull();
    destroy(east);
    tick(state);
    expect(at(state, 'raidDefeated')).toBe(state.tick);
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it.each([
    ['west', 'westCentre', WEST_CAMP],
    ['east', 'eastCentre', EAST_SITE],
  ] as const)('leaves time to replace the %s camp centre', (_, place, middle) => {
    for (const when of ['before', 'after']) {
      const state = raided();
      const [, x] = PLACES[place];
      destroy(state.buildings.filter((one) => one.type === 'campCentre' && one.x === x));
      if (when === 'after') destroy(raiders(state).flat());
      tick(state);
      expect(at(state, 'campCentreLost')).toBe(state.tick);
      expect(state.result).toBeUndefined();
      run(state, 0.5);
      expect(at(state, 'raidDefeated')).toBeNull();
      expect(state.story?.goals.at(-1)?.place).toMatchObject(middle);
      build(state, place);
      if (when === 'before') {
        run(state, 0.5);
        expect(at(state, 'raidDefeated')).toBeNull();
        destroy(raiders(state).flat());
      }
      run(state, 0.1);
      expect(at(state, 'raidDefeated'), when).not.toBeNull();
    }
  });

  it('still comes when a camp centre is missing just then', () => {
    const state = bothCamps();
    destroy(state.buildings.filter(({ type, x }) => type === 'campCentre' && x > 80));
    runUntil(state, 'firstWaveSetOut', hotEdge.raidDelay + 1);
    run(state, 2);
    expect(raiders(state)).toHaveLength(2);
  });
});

describe('the harder version (AC-ENC-002.8)', () => {
  it('has the same map and goals, and red in two of the shelters', () => {
    expect(HOT_EDGE_HARDER.map).toBe(HOT_EDGE.map);
    expect(HOT_EDGE_HARDER.story).toBe(HOT_EDGE.story);
    const state = start(HOT_EDGE_HARDER);
    expect(state.harder).toBe(true);
    expect(start().harder).toBe(false);
    for (const name of SHELTER_GUARDS) {
      expect(buildingsOfOutpost(state, name).map(({ type }) => type)).toEqual(['gunTurret']);
      const guards = state.units.filter(({ guardPost }) => guardPost?.group === name);
      expect(guards).toHaveLength(3);
      expect(buildingsOfOutpost(start(), name)).toEqual([]);
    }
  });

  it('has red where flares hurt none of them', () => {
    const state = onTheWay(HOT_EDGE_HARDER);
    runUntil(state, 'firstFlareEnded', 120);
    expect(unitsOf(state, 'red').every(({ type, health }) => health === UNITS[type].health)).toBe(
      true,
    );
  });

  it('speaks of the shelters when one is seen, and when both are taken', () => {
    const state = onTheWay(HOT_EDGE_HARDER);
    expect(at(state, 'heldShelterSeen')).toBeNull();
    const scout = createUnit(state, 'scoutVehicle', 'blue', NORTH_SHELTER.x - 7, NORTH_SHELTER.y);
    scout.health = 1e6;
    runUntil(state, 'heldShelterSeen', 1);
    const held = (name: string) => [
      ...state.units.filter(({ guardPost }) => guardPost?.group === name),
      ...buildingsOfOutpost(state, name),
    ];
    destroy(held(SHELTER_GUARDS[0]));
    run(state, 0.5);
    expect(at(state, 'heldSheltersTaken')).toBeNull();
    destroy(held(SHELTER_GUARDS[1]));
    run(state, 0.1);
    expect(at(state, 'heldSheltersTaken')).not.toBeNull();
  });

  it('says nothing of held shelters in the normal version', () => {
    const state = onTheWay();
    run(state, 5);
    expect(at(state, 'heldShelterSeen')).toBeNull();
    expect(at(state, 'heldSheltersTaken')).toBeNull();
  });
});

describe('losing (AC-ENC-001.5)', () => {
  it('takes every camp centre and mobile camp', () => {
    const state = start();
    tick(state);
    destroy(mobileCamps(state));
    tick(state);
    expect(at(state, 'missionLost')).toBe(state.tick);
    expect(state.result?.outcome).toBe('lost');
  });

  it('does not take the first camp centre while the second camp is on its way', () => {
    const state = onTheWay();
    destroy(state.buildings.filter(({ type }) => type === 'campCentre'));
    run(state, 1);
    expect(state.result).toBeUndefined();
    destroy(mobileCamps(state));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  it('does not take it while the second camp still waits at the edge', () => {
    const state = withCamp(['fuelPlant', 'refinery', 'barracks', 'factory']);
    // They see the whole edge, so nothing can come in out of sight.
    for (let y = 2; y < state.map.height; y += 6) {
      createUnit(state, 'scoutVehicle', 'blue', 1.5, y + 0.5).health = 1e6;
    }
    tick(state);
    tick(state);
    expect(mobileCamps(state)).toEqual([]);
    destroy(state.buildings.filter(({ type }) => type === 'campCentre'));
    run(state, 1);
    expect(state.result).toBeUndefined();
    run(state, VALUES.story.arrivalPatience + 1);
    expect(mobileCamps(state)).toHaveLength(1);
  });
});

describe('a mobile camp that is being made without a camp centre', () => {
  function making(): MissionState {
    const state = onTheWay();
    state.resources.blue = { substrate: 5000, water: 1000 };
    const factory = state.buildings.find(({ type }) => type === 'vehicleFactory') as Building;
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'mobileCamp' },
    ]);
    destroy(state.buildings.filter(({ type }) => type === 'campCentre'));
    destroy(mobileCamps(state));
    tick(state);
    return state;
  }

  it('keeps the mission going while there is a fuel plant to make it', () => {
    const state = making();
    expect(state.result).toBeUndefined();
    run(state, 180);
    expect(mobileCamps(state)).toHaveLength(1);
  });

  it('does not without one, because it would never be done (AC-TUT-001.5)', () => {
    const state = making();
    destroy(
      state.buildings.filter(({ type, faction }) => type === 'fuelPlant' && faction === 'blue'),
    );
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });
});

describe('a player who has nothing left (AC-TUT-001.5)', () => {
  const wait = encirclement.advance + 1;
  const poor = (state: MissionState) => {
    state.resources.blue = { substrate: 0, water: 0 };
    return state;
  };

  it('is given what the next building for goal 2 costs, one after another', () => {
    const state = poor(withCamp([]));
    for (const [place, type] of [
      ['fuelPlant', 'fuelPlant'],
      ['refinery', 'substrateRefinery'],
      ['barracks', 'barracks'],
      ['factory', 'vehicleFactory'],
    ] as const) {
      poor(state);
      run(state, wait);
      expect(state.resources.blue.substrate).toBe(COSTS[type].substrate);
      build(state, place);
      // Nobody harvests.
      state.units = state.units.filter((unit) => unit.type !== 'harvester');
    }
    run(state, 1);
    expect(current(state)).toEqual(['siteReached']);
  });

  it('is lost at goal 1 without the mobile camp', () => {
    const state = poor(start());
    destroy(mobileCamps(state));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
  });

  /** Without substrate, factory, refinery or mobile camp, but with a camp centre. */
  const ruined = (state: MissionState) => {
    const gone = ['vehicleFactory', 'substrateRefinery', 'waterPump', 'mobileCamp', 'harvester'];
    destroy(
      state.buildings.filter(({ faction, type }) => faction === 'blue' && gone.includes(type)),
    );
    destroy(unitsOf(state, 'blue').filter(({ type }) => gone.includes(type)));
    tick(state);
    return poor(state);
  };

  /** Constructs and makes only what is given, until there is a mobile camp again. */
  function recover(state: MissionState): void {
    for (const [type, x, y] of [PLACES.refinery, PLACES.factory]) {
      run(state, wait);
      tick(state, [{ type: 'construct', faction: 'blue', buildingType: type, x, y }]);
      expect(state.buildings.some((one) => one.type === type && one.x === x)).toBe(true);
      run(state, 60);
      destroy(unitsOf(state, 'blue', 'harvester'));
      tick(state);
      poor(state);
    }
    const factory = state.buildings.find(
      ({ type, faction }) => type === 'vehicleFactory' && faction === 'blue',
    ) as Building;
    run(state, wait);
    expect(state.resources.blue).toMatchObject({
      substrate: UNITS.mobileCamp.substrate,
      water: UNITS.mobileCamp.water,
    });
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'mobileCamp' },
    ]);
    run(state, 200);
    expect(mobileCamps(state)).toHaveLength(1);
  }

  it('gets another mobile camp at goal 3', () => {
    const state = ruined(onTheWay());
    recover(state);
    expect(current(state)).toEqual(['siteReached']);
  });

  it('gets another mobile camp at goal 4', () => {
    const state = onTheWay();
    put((mobileCamps(state) as [Unit])[0], EAST_SITE);
    run(state, 0.2);
    ruined(state);
    recover(state);
    expect(current(state)).toEqual(['secondCampDeployed']);
  });

  it('gets another mobile camp at goal 5, when a camp centre is lost', () => {
    const state = raided();
    destroy(raiders(state).flat());
    destroy(state.buildings.filter(({ type, x }) => type === 'campCentre' && x > 80));
    ruined(state);
    recover(state);
    expect(current(state)).toEqual(['raidDefeated']);
  });

  it('is given nothing while a harvester brings in more, until nothing is left to harvest', () => {
    const state = poor(withCamp(['fuelPlant', 'refinery', 'barracks']));
    const harvester = createUnit(state, 'harvester', 'blue', 16.5, 28.5);
    tick(state, [{ type: 'stop', faction: 'blue', unitIds: [harvester.id] }]);
    run(state, wait);
    expect(state.resources.blue.substrate).toBeLessThan(COSTS.vehicleFactory.substrate);
    state.map.substrate.fill(0);
    destroy([harvester]);
    poor(state);
    run(state, wait);
    expect(state.resources.blue.substrate).toBe(COSTS.vehicleFactory.substrate);
  });

  it('is given it when the only field left is one that they have not discovered', () => {
    const state = poor(withCamp(['fuelPlant', 'refinery', 'barracks']));
    createUnit(state, 'harvester', 'blue', 16.5, 28.5);
    state.map.substrate.forEach((_, index) => {
      if (index % state.map.width < 60) state.map.substrate[index] = 0;
    });
    expect(state.map.substrate.some((amount) => amount > 0)).toBe(true);
    run(state, wait);
    expect(state.resources.blue.substrate).toBe(COSTS.vehicleFactory.substrate);
  });

  it('is given it when the refinery will never be finished, as its camp centre is gone', () => {
    const state = poor(withCamp(['fuelPlant']));
    placeBuilding(state, 'substrateRefinery', 'blue', 13, 20, { finished: false, campId: 9999 });
    run(state, wait);
    expect(state.resources.blue.substrate).toBe(COSTS.substrateRefinery.substrate);
  });

  it('is given it again when it was spent on something else, but not sooner', () => {
    const state = poor(withCamp(['fuelPlant']));
    let given = 0;
    for (let left = secondsToTicks(5 * wait); left > 0; left--) {
      tick(state);
      given += state.resources.blue.substrate;
      poor(state);
    }
    expect(given).toBeGreaterThanOrEqual(4 * COSTS.substrateRefinery.substrate);
    expect(given).toBeLessThanOrEqual(5 * COSTS.substrateRefinery.substrate);
  });

  it('is given nothing at goal 5 while both camp centres stand, or while a mobile camp is left', () => {
    for (const state of [bothCamps(), onTheWay()]) {
      state.units = state.units.filter(({ type }) => type !== 'harvester');
      poor(state);
      run(state, wait);
      expect(state.resources.blue.substrate).toBe(0);
    }
  });
});

describe('playing The hot edge with orders (AC-ENC-001.8)', () => {
  /** What only happens to somebody who does worse, or who fights the outpost. */
  const NOT_HEARD = [
    'firstFlareStartedUnitInOpen',
    'outpostSeen',
    'outpostFought',
    'outpostGuardsDestroyed',
    'secondCampLost',
    'campCentreLost',
  ];
  const HARDER_ONLY = ['heldShelterSeen', 'heldSheltersTaken'];

  it.each([
    ['normal', HOT_EDGE, 5, HARDER_ONLY],
    ['harder', HOT_EDGE_HARDER, 8, []],
  ] as const)('wins the %s version, and hears the messages', (_, scenario, tanks, silent) => {
    const state = playHotEdge(scenario, { tanks, ticks: secondsToTicks(25 * 60) });
    expect(state.result?.outcome).toBe('won');
    expect(state.bonuses).toEqual([]);
    const minutes = (state.result?.ticks ?? NaN) / secondsToTicks(60);
    // Somebody who gives perfect orders needs less than the 15 to 20 minutes (AC-ENC-001.3).
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThan(20);
    const quiet: readonly string[] = [...NOT_HEARD, ...silent];
    for (const { when, onLoss } of DIALOGUE.hotEdge.radio) {
      if (!onLoss && !quiet.includes(when)) expect(at(state, when), when).not.toBeNull();
    }
  });
});
