import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { CAMP_MARKS, ICE, NORTH_NEST, OUTPOST, ROUND_ICE } from '../map/dark-edge-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { DARK_EDGE, DARK_EDGE_HARDER } from '../scenarios/dark-edge';
import { type Scenario, SCENARIOS } from '../scenarios/scenario';
import { playDarkEdge } from '../testing/dark-edge-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { type Pack, sendPack } from '../wildlife/packs';
import { ICE_GUARDS, OUTPOST_GUARDS } from './dark-edge';
import { DIALOGUE } from './dialogue';

const { darkEdge, encirclement, buildings: COSTS, units: UNITS } = VALUES;
const VERSIONS: [string, Scenario][] = [
  ['normal', DARK_EDGE],
  ['harder', DARK_EDGE_HARDER],
];

const start = (scenario = DARK_EDGE) => createMission({ scenario, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string, type?: string): Unit[] =>
  units.filter((unit) => unit.faction === faction && (!type || unit.type === type));
const mobileCamps = (state: MissionState) => unitsOf(state, 'blue', 'mobileCamp');
const nippers = (state: MissionState) => unitsOf(state, 'wildlife', 'nipper');
const slabs = (state: MissionState) => unitsOf(state, 'wildlife', 'slab');
const guards = (state: MissionState, group: string) =>
  state.units.filter(({ guardPost }) => guardPost?.group === group);
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));

function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  /** At the west mark. */
  centre: ['campCentre', 38, 25],
  /** At the start, far from the ice. */
  farCentre: ['campCentre', 7, 25],
  fuelPlant: ['fuelPlant', 34, 21],
  refinery: ['substrateRefinery', 33, 24],
  barracks: ['barracks', 37, 22],
  factory: ['vehicleFactory', 37, 29],
  pump1: ['waterPump', 45, 23],
  pump2: ['waterPump', 45, 26],
  pump3: ['waterPump', 45, 29],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;
const PUMPS = ['pump1', 'pump2', 'pump3'] as const;

/** Adds finished buildings. */
const build = (state: MissionState, ...places: Place[]): Building[] =>
  places.map((place) => {
    const [type, x, y] = PLACES[place];
    return placeBuilding(state, type, 'blue', x, y, { finished: true });
  });

/** A mission with these buildings, and without the units of the start and any animal. */
function withCamp(places: Place[], scenario = DARK_EDGE, centre: Place = 'centre'): MissionState {
  const state = start(scenario);
  state.units = state.units.filter(({ faction }) => faction === 'red');
  build(state, centre, ...places);
  return state;
}

/** The slabs are gone and the pack at the ice has come and gone: goal 3. */
function iceCleared(places: Place[] = []): MissionState {
  const state = withCamp(places);
  const scout = createUnit(state, 'scoutVehicle', 'blue', ICE.x - 5, ICE.y);
  run(state, 0.1);
  destroy([...slabs(state), ...nippers(state), scout]);
  run(state, 0.1);
  expect(at(state, 'iceCleared')).not.toBeNull();
  return state;
}

describe('the start of The dark edge (REQ-ENC-003)', () => {
  it('can be opened by its name, and so can the harder version', () => {
    expect(SCENARIOS['darkEdge']).toBe(DARK_EDGE);
    expect(SCENARIOS['darkEdgeHarder']).toBe(DARK_EDGE_HARDER);
  });

  it.each(VERSIONS)('has the units and what can be made in the %s version', (_, scenario) => {
    const state = start(scenario);
    const own = unitsOf(state, 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
    ]);
    // The same as in The hot edge, where each is listed.
    expect(scenario.canMake).toBe(SCENARIOS['hotEdge']?.canMake);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.darkEdge;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it.each(VERSIONS)('has the outpost of the %s version (AC-ENC-003.6)', (_, scenario) => {
    const state = start(scenario);
    const types = buildingsOfOutpost(state, OUTPOST_GUARDS).map(({ type }) => type);
    const expected = ['barracks', 'campCentre', 'fuelPlant', 'fuelPlant', 'gunTurret', 'gunTurret'];
    if (scenario.harder) expected.push('vehicleFactory');
    expect(types.filter((type) => type !== 'wall').sort()).toEqual(expected);
    const units = guards(state, OUTPOST_GUARDS);
    expect(countOf(units, 'rifleInfantry')).toBe(4);
    expect(countOf(units, 'rocketInfantry')).toBe(3);
    expect(countOf(units, 'mainTank')).toBe(3);
  });
});

describe('the first camp (AC-ENC-003.1, AC-ENC-003.4)', () => {
  it('has a goal that marks every place, and is done by a camp at one of them', () => {
    const state = start();
    const [mark, ...others] = CAMP_MARKS;
    tick(state);
    expect(goal(state, 'campDeployed')).toMatchObject({ place: mark, otherPlaces: others });
    const [camp] = mobileCamps(state) as [Unit];
    Object.assign(camp, { ...others[1], prevX: others[1].x, prevY: others[1].y });
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    expect(current(state)).toEqual(['campDeployed']);
    runUntil(state, 'campDeployed', 6);
    expect(current(state)).toEqual(['iceCleared']);
    expect(goal(state, 'iceCleared')).toMatchObject({ place: ICE, otherPlaces: [] });
    expect(at(state, 'campTooFar')).toBeNull();
  });

  it('does not count out of reach of the ice, which is spoken of, but a second one does', () => {
    const state = start();
    const [camp] = mobileCamps(state) as [Unit];
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    runUntil(state, 'campTooFar', 6);
    run(state, 5);
    expect(current(state)).toEqual(['campDeployed']);
    expect(state.result).toBeUndefined();

    build(state, 'fuelPlant', 'refinery');
    const factory = build(state, 'factory')[0] as Building;
    state.resources.blue = { substrate: 1000, water: 200 };
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'mobileCamp' },
    ]);
    run(state, UNITS.mobileCamp.buildTime + 5);
    const second = (mobileCamps(state) as [Unit])[0];
    const orders = { faction: 'blue', unitIds: [second.id] } as const;
    destroy(state.buildings.filter(({ id }) => id === factory.id));
    tick(state, [{ type: 'move', ...orders, ...CAMP_MARKS[0] }]);
    run(state, 15);
    tick(state, [{ type: 'deploy', ...orders }]);
    runUntil(state, 'campDeployed', 6);
  });
});

describe('the ice (AC-ENC-003.3)', () => {
  it('has two slabs, and a pack that comes when somebody is near', () => {
    const state = start();
    expect(slabs(state)).toHaveLength(2);
    run(state, 5);
    expect(nippers(state)).toEqual([]);
    createUnit(state, 'rifleInfantry', 'blue', ICE.x - darkEdge.icePack.near + 0.5, ICE.y);
    tick(state);
    expect(nippers(state)).toHaveLength(darkEdge.icePack.size);
    run(state, 1);
    expect(nippers(state).length).toBeLessThanOrEqual(darkEdge.icePack.size);
  });

  it.each(CAMP_MARKS.map((mark, i) => [['west', 'north', 'south'][i], mark] as const))(
    'has the pack go for the player who comes from the %s, not for the outpost',
    (_, mark) => {
      const state = start();
      const away = distance(mark, ICE);
      const near = darkEdge.icePack.near - 0.5;
      const x = ICE.x + ((mark.x - ICE.x) / away) * near;
      const y = ICE.y + ((mark.y - ICE.y) / away) * near;
      const tank = createUnit(state, 'mainTank', 'blue', x, y);
      tick(state);
      expect(state.packs.map(({ targetId }) => targetId)).toEqual([tank.id]);
      run(state, 25);
      expect(tank.health).toBeLessThan(UNITS.mainTank.health);
    },
  );

  it('has the pack come too when a slab is shot from afar', () => {
    const state = start();
    const [slab] = slabs(state) as [Unit];
    const { x, y } = ICE;
    Object.assign(slab, { x: x - 8, y, prevX: x - 8, prevY: y });
    slab.grazing = { ...(slab.grazing as NonNullable<Unit['grazing']>), home: { x: x - 8, y } };
    createUnit(state, 'rocketInfantry', 'blue', x - 13, y);
    const [shooter] = unitsOf(state, 'blue', 'rocketInfantry').slice(-1) as [Unit];
    tick(state);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: [shooter.id], targetId: slab.id }]);
    runUntil(state, 'slabProvoked', 5);
    run(state, 0.1);
    expect(at(state, 'icePackSent')).not.toBeNull();
  });

  it('is clear when the slabs and the pack are gone, and not before', () => {
    const state = withCamp([]);
    const slab = createUnit(state, 'slab', 'wildlife', ICE.x, ICE.y);
    createUnit(state, 'mainTank', 'blue', ICE.x - 8, ICE.y);
    run(state, 0.1);
    expect(current(state)).toEqual(['iceCleared']);
    destroy([slab]);
    run(state, 0.1);
    expect(at(state, 'iceCleared')).toBeNull();
    destroy(nippers(state));
    run(state, 0.1);
    expect(at(state, 'iceCleared')).not.toBeNull();
    expect(current(state)).toEqual(['pumpsBuilt']);
  });

  it('does not count a pack that goes for the pumps', () => {
    const state = withCamp(['pump1']);
    createUnit(state, 'mainTank', 'blue', ICE.x - 8, ICE.y).health = 1e6;
    run(state, 0.1);
    const ofIce = nippers(state);
    runUntil(state, 'pumpPackSent', darkEdge.packInterval + 1);
    run(state, 0.1);
    destroy(ofIce);
    expect(nippers(state).some(({ health }) => health > 0)).toBe(true);
    run(state, 0.1);
    expect(at(state, 'iceCleared')).not.toBeNull();
  });

  it('counts when it was cleared before the camp stands (AC-TUT-001.4)', () => {
    const state = start();
    createUnit(state, 'mainTank', 'blue', ICE.x - 8, ICE.y);
    tick(state);
    destroy([...slabs(state), ...nippers(state)]);
    run(state, 1);
    expect(current(state)).toEqual(['campDeployed']);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['pumpsBuilt']);
  });
});

describe('the three pumps (AC-ENC-003.1)', () => {
  it('are counted when they are finished', () => {
    const state = iceCleared();
    expect(goal(state, 'pumpsBuilt')).toMatchObject({ count: { now: 0, needed: 3 }, place: ICE });
    const [type, x, y] = PLACES.pump1;
    placeBuilding(state, type, 'blue', x, y, { finished: false });
    build(state, 'pump2');
    tick(state);
    expect(goal(state, 'pumpsBuilt')?.count).toEqual({ now: 1, needed: 3 });
  });

  it('have to be replaced when one is lost before the goal is done, and not after', () => {
    const state = iceCleared();
    const [first] = build(state, 'pump1', 'pump2') as [Building];
    run(state, 0.1);
    destroy([first]);
    run(state, 0.1);
    expect(at(state, 'pumpLost')).not.toBeNull();
    build(state, 'pump3');
    run(state, 0.1);
    expect(current(state)).toEqual(['pumpsBuilt']);
    build(state, 'pump1');
    run(state, 0.1);
    expect(current(state)).toEqual(['outpostDestroyed']);
    destroy(buildings(state, 'blue', 'waterPump'));
    run(state, 0.1);
    expect(current(state)).toEqual(['outpostDestroyed']);
  });

  it('are not spoken of as lost once there were three', () => {
    const state = iceCleared([...PUMPS]);
    run(state, 0.1);
    expect(at(state, 'pumpsBuilt')).not.toBeNull();
    destroy(buildings(state, 'blue', 'waterPump').slice(0, 1));
    run(state, 0.1);
    expect(at(state, 'pumpLost')).toBeNull();
  });

  it('mark where a camp can go when that at the ice is lost', () => {
    const state = iceCleared(['fuelPlant']);
    build(state, 'farCentre');
    destroy(state.buildings.filter(({ type, x }) => type === 'campCentre' && x > 30));
    run(state, 0.1);
    const [mark, ...others] = CAMP_MARKS;
    expect(goal(state, 'pumpsBuilt')).toMatchObject({ place: mark, otherPlaces: others });
  });
});

describe('the packs that go for the pumps (AC-ENC-003.5)', () => {
  /** Runs on and gives the size of every pack that comes, by the seconds after `from`. */
  function packsWithin(state: MissionState, seconds: number, from: number): [number, number][] {
    const came: [number, number][] = [];
    for (let left = secondsToTicks(seconds); left > 0; left--) {
      tick(state);
      if (nippers(state).length === 0) continue;
      came.push([(state.tick - from) / secondsToTicks(1), nippers(state).length]);
      const [pack] = state.packs;
      expect(buildings(state, 'blue', 'waterPump').map(({ id }) => id)).toContain(pack?.targetId);
      destroy(nippers(state));
      tick(state);
      left--;
    }
    return came;
  }

  it('come every 100 seconds from the first pump, until 120 seconds after the third', () => {
    const state = iceCleared();
    expect(packsWithin(state, 150, 0)).toEqual([]);
    build(state, 'pump1');
    tick(state);
    const first = at(state, 'firstPumpFinished') as number;
    expect(packsWithin(state, 350, first)).toEqual([
      [100, 4],
      [200, 5],
      [300, 6],
    ]);
    build(state, 'pump2', 'pump3');
    tick(state);
    // The third stands after about 350 seconds, so they stop after 470.
    expect(packsWithin(state, 400, first)).toEqual([[400, 6]]);
  });

  it('go on when one of three pumps is lost before the goal is done', () => {
    const state = withCamp([...PUMPS]);
    tick(state);
    expect(at(state, 'thirdPumpFinished')).not.toBeNull();
    run(state, 50);
    destroy(buildings(state, 'blue', 'waterPump').slice(0, 1));
    tick(state);
    expect(at(state, 'thirdPumpFinished')).toBeNull();
    const first = at(state, 'firstPumpFinished') as number;
    expect(packsWithin(state, 260, first).map(([time]) => time)).toEqual([100, 200, 300]);
  });

  it('are spoken of when one is seen', () => {
    const state = iceCleared(['pump1']);
    runUntil(state, 'pumpPackSent', darkEdge.packInterval + 1);
    expect(at(state, 'pumpPackSeen')).toBeNull();
    runUntil(state, 'pumpPackSeen', 40);
  });
});

describe('the outpost (AC-ENC-003.6)', () => {
  const theirs = (state: MissionState) => buildingsOfOutpost(state, OUTPOST_GUARDS);
  const atOutpost = () => {
    const state = iceCleared([...PUMPS]);
    run(state, 0.1);
    expect(goal(state, 'outpostDestroyed')?.place).toMatchObject({ ...OUTPOST });
    return state;
  };

  it('is gone without its walls and its guards, and that wins the mission', () => {
    const state = atOutpost();
    const all = theirs(state).filter(({ type }) => type !== 'wall');
    const last = all.find(({ type }) => type === 'barracks');
    destroy(all.filter((one) => one !== last));
    run(state, 0.1);
    expect(at(state, 'outpostCentreDestroyed')).not.toBeNull();
    expect(at(state, 'outpostDestroyed')).toBeNull();
    destroy([last as Building]);
    run(state, 0.1);
    expect(at(state, 'outpostDestroyed')).not.toBeNull();
    expect(theirs(state).some(({ type }) => type === 'wall')).toBe(true);
    expect(guards(state, OUTPOST_GUARDS).length).toBeGreaterThan(0);
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('counts a building that was hijacked, but its camp centre can not be', () => {
    const state = atOutpost();
    destroy(guards(state, OUTPOST_GUARDS));
    const one = (type: BuildingType) => buildings(state, 'red', type)[0] as Building;
    const [barracks, centre] = [one('barracks'), one('campCentre')];
    destroy(theirs(state).filter((other) => other !== barracks && other !== centre));
    const hijack = (target: Building) => {
      const { x, y } = middleOf(target);
      const bot = createUnit(state, 'repairBot', 'blue', x - 2.5, y);
      tick(state);
      tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: target.id }]);
      run(state, VALUES.hijack.time + 2);
    };
    hijack(barracks);
    expect(barracks.faction).toBe('blue');
    hijack(centre);
    expect(centre.faction).toBe('red');
    expect(at(state, 'outpostDestroyed')).toBeNull();
    destroy([centre]);
    run(state, 0.1);
    expect(at(state, 'outpostDestroyed')).not.toBeNull();
  });

  it('is spoken of when it is seen, and when it is attacked', () => {
    const state = atOutpost();
    destroy(guards(state, OUTPOST_GUARDS));
    const tank = createUnit(state, 'mainTank', 'blue', 69.8, 25.5);
    tank.health = 1e6;
    runUntil(state, 'outpostSeen', 2);
    expect(at(state, 'outpostAttacked')).toBeNull();
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 72.5, y: 25.5 }]);
    runUntil(state, 'outpostAttacked', 20);
  });
});

describe('the flares (AC-ENC-003.2)', () => {
  it('come again and again once a camp stands, and only cut fuel', () => {
    const state = start();
    run(state, 60);
    expect(state.flaresBegun).toBe(0);
    build(state, 'farCentre');
    tick(state);
    const stood = at(state, 'firstCampStands') as number;
    const called: number[] = [];
    for (let i = 0; i < secondsToTicks(darkEdge.firstFlare + darkEdge.flareInterval + 60); i++) {
      const before = flareStatus(state).phase;
      tick(state);
      if (before === 'none' && flareStatus(state).phase === 'coming') called.push(state.tick);
    }
    const first = stood + secondsToTicks(darkEdge.firstFlare);
    expect(called).toEqual([first, first + secondsToTicks(darkEdge.flareInterval)]);
    expect(state.flaresBegun).toBe(2);
    expect(at(state, 'firstFlareAnnounced')).toBe(first);
    expect(unitsOf(state, 'blue').every(({ type, health }) => health === UNITS[type].health)).toBe(
      true,
    );
  });
});

describe('the harder version (AC-ENC-003.7)', () => {
  const held = (state: MissionState) => buildingsOfOutpost(state, ICE_GUARDS);

  it('has the same map and goals, and red on the ice in place of the animals', () => {
    expect(DARK_EDGE_HARDER.map).toBe(DARK_EDGE.map);
    expect(DARK_EDGE_HARDER.story).toBe(DARK_EDGE.story);
    const state = start(DARK_EDGE_HARDER);
    expect(state.harder).toBe(true);
    expect(slabs(state)).toEqual([]);
    expect(
      held(state)
        .map(({ type }) => type)
        .sort(),
    ).toEqual(['gunTurret', 'gunTurret', 'waterPump']);
    const units = guards(state, ICE_GUARDS);
    expect(countOf(units, 'rifleInfantry')).toBe(2);
    expect(countOf(units, 'rocketInfantry')).toBe(2);
    expect(countOf(units, 'mainTank')).toBe(1);
    expect(held(start())).toEqual([]);
  });

  it('has no pack at the ice', () => {
    const state = withCamp([], DARK_EDGE_HARDER);
    createUnit(state, 'mainTank', 'blue', ICE.x - 8, ICE.y);
    run(state, 2);
    expect(nippers(state)).toEqual([]);
  });

  it.each([
    ['a guard', (state: MissionState) => guards(state, ICE_GUARDS)[0]],
    ['a turret', (state: MissionState) => held(state).find(({ type }) => type === 'gunTurret')],
    ['the pump', (state: MissionState) => held(state).find(({ type }) => type === 'waterPump')],
  ])('has the ice clear only once %s is gone too', (_, leftOf) => {
    const state = withCamp([], DARK_EDGE_HARDER);
    tick(state);
    const left = leftOf(state) as Unit | Building;
    destroy([...guards(state, ICE_GUARDS), ...held(state)].filter((one) => one !== left));
    run(state, 0.1);
    expect(current(state)).toEqual(['iceCleared']);
    destroy([left]);
    run(state, 0.1);
    expect(current(state)).toEqual(['pumpsBuilt']);
  });

  it('counts a pump that was hijacked for both goals, and speaks of it', () => {
    const state = withCamp(['pump1', 'pump2'], DARK_EDGE_HARDER);
    destroy([
      ...guards(state, ICE_GUARDS),
      ...held(state).filter(({ type }) => type === 'gunTurret'),
    ]);
    const [pump] = held(state).filter(({ type }) => type === 'waterPump') as [Building];
    const { x, y } = middleOf(pump);
    const bot = createUnit(state, 'repairBot', 'blue', x - 3, y);
    tick(state);
    expect(at(state, 'enemyPumpSeen')).not.toBeNull();
    expect(at(state, 'iceCleared')).toBeNull();
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: pump.id }]);
    runUntil(state, 'pumpHijacked', 10);
    run(state, 0.1);
    expect(at(state, 'iceCleared')).not.toBeNull();
    expect(at(state, 'pumpsBuilt')).not.toBeNull();
  });

  /** The raiders that have come out so far. */
  const raiders = (state: MissionState) => {
    const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
    return state.units.filter(({ id }) => ids.includes(id));
  };

  it('sends raids from the outpost, with every unit of them', () => {
    const state = withCamp([], DARK_EDGE_HARDER);
    tick(state);
    const stood = at(state, 'firstCampStands') as number;
    runUntil(state, 'firstRaidSetOut', darkEdge.firstRaid + 1);
    expect(state.tick - stood).toBe(secondsToTicks(darkEdge.firstRaid));
    run(state, 3);
    const units = raiders(state);
    expect(units.every((unit) => distance(unit, OUTPOST) < 16)).toBe(true);
    for (const [type, count] of Object.entries(darkEdge.raid)) {
      expect(countOf(units, type), type).toBe(count);
    }
    const target = state.buildings.find(({ id }) => id === state.raids.active[0]?.targetId);
    expect(target?.type).toBe('campCentre');
    destroy(units);
    run(state, darkEdge.raidInterval);
    expect(state.raids.active.map(({ number }) => number)).toEqual([2]);
  });

  it('sends none once the buildings that make them are gone', () => {
    const state = withCamp([], DARK_EDGE_HARDER);
    const makers = ['barracks', 'vehicleFactory'];
    destroy(buildings(state, 'red').filter(({ type }) => makers.includes(type)));
    run(state, darkEdge.firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
  });

  it('is the only one with raids', () => {
    const state = withCamp([]);
    run(state, darkEdge.firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
  });
});

describe('the way round the ice in the harder version (AC-ENC-003.8)', () => {
  const onIce = (state: MissionState) => [
    ...guards(state, ICE_GUARDS),
    ...buildingsOfOutpost(state, ICE_GUARDS),
  ];
  const WEST = [38, 25] as const;
  const SOUTH = [49, 37] as const;

  it.each(
    [4, 5, 6].flatMap((size) =>
      (
        [
          ['west', WEST, 45, 23],
          ['west', WEST, 45, 26],
          ['west', WEST, 45, 29],
          ['south', SOUTH, 46, 30],
          ['south', SOUTH, 48, 30],
        ] as const
      ).map(([side, centre, x, y]) => [size, side, x, y, centre] as const),
    ),
  )('brings a pack of %i to the pump of a %s camp at (%i, %i)', (size, _, x, y, centre) => {
    const state = start(DARK_EDGE_HARDER);
    state.units = state.units.filter(({ faction }) => faction === 'red');
    placeBuilding(state, 'campCentre', 'blue', centre[0], centre[1], { finished: true });
    const pump = placeBuilding(state, 'waterPump', 'blue', x, y, { finished: true });
    const theirs = onIce(state).length;
    const pack = sendPack(state, NORTH_NEST, size, pump.id, null, {
      hunts: 'blue',
      via: ROUND_ICE,
    });
    for (
      let left = secondsToTicks(30);
      left > 0 && pump.health === COSTS.waterPump.health;
      left--
    ) {
      tick(state);
    }
    expect(pump.health).toBeLessThan(COSTS.waterPump.health);
    expect(pack.unitIds).toHaveLength(size);
    expect(onIce(state)).toHaveLength(theirs);
  });

  /** The packs for the pumps as they set out: the first from the south nest, the second from the north. */
  function firstTwo(state: MissionState): [Pack, Pack] {
    tick(state);
    const sent = [1, 2].map(() => {
      const before = state.packs.length;
      for (let left = secondsToTicks(darkEdge.packInterval + 1); left > 0; left--) {
        tick(state);
        if (state.packs.length > before) break;
      }
      const pack = JSON.parse(JSON.stringify(state.packs.at(-1))) as Pack;
      destroy(nippers(state));
      tick(state);
      return pack;
    });
    return sent as [Pack, Pack];
  }

  it('is given to packs from the north nest while El Mandato hold the ice', () => {
    const [south, north] = firstTwo(withCamp(['pump1'], DARK_EDGE_HARDER));
    expect(south.via ?? []).toEqual([]);
    expect(north.via).toEqual(ROUND_ICE);
  });

  it('is not given once the ice is clear', () => {
    const state = withCamp(['pump1'], DARK_EDGE_HARDER);
    destroy(onIce(state));
    for (const pack of firstTwo(state)) expect(pack.via ?? []).toEqual([]);
  });

  it('is never given in the normal version', () => {
    for (const pack of firstTwo(withCamp(['pump1']))) expect(pack.via ?? []).toEqual([]);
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

  it('does not happen while a camp is left that is out of reach of the ice', () => {
    const state = iceCleared();
    build(state, 'farCentre');
    destroy(state.buildings.filter(({ type, x }) => type === 'campCentre' && x > 30));
    destroy(unitsOf(state, 'blue'));
    run(state, 1);
    expect(state.result).toBeUndefined();
  });

  it('does not happen after the last goal', () => {
    const state = iceCleared([...PUMPS]);
    destroy(buildingsOfOutpost(state, OUTPOST_GUARDS));
    run(state, 0.1);
    destroy(buildings(state, 'blue'));
    run(state, VALUES.story.lastWords);
    expect(at(state, 'missionLost')).toBeNull();
    expect(state.result?.outcome).toBe('won');
  });
});

describe('a player who has nothing left (AC-TUT-001.5)', () => {
  const wait = encirclement.advance + 1;
  const poor = (state: MissionState) => {
    state.resources.blue = { substrate: 0, water: 0 };
    return state;
  };
  /** Runs with nobody to harvest, and gives what the player is given. */
  const given = (state: MissionState) => {
    destroy(unitsOf(state, 'blue', 'harvester'));
    run(state, 0.1);
    poor(state);
    run(state, wait);
    return state.resources.blue;
  };

  it('is given a second mobile camp step by step after deploying too far away', () => {
    const state = withCamp([], DARK_EDGE, 'farCentre');
    const costs = [
      ['fuelPlant', COSTS.fuelPlant],
      ['refinery', COSTS.substrateRefinery],
      ['factory', COSTS.vehicleFactory],
    ] as const;
    for (const [place, { substrate }] of costs) {
      expect(given(state).substrate, place).toBe(substrate);
      build(state, place);
    }
    expect(given(state)).toMatchObject({
      substrate: UNITS.mobileCamp.substrate,
      water: UNITS.mobileCamp.water,
    });
    const factory = buildings(state, 'blue', 'vehicleFactory')[0] as Building;
    const order: Command = {
      type: 'enqueue',
      faction: 'blue',
      buildingId: factory.id,
      unitType: 'mobileCamp',
    };
    tick(state, [order]);
    run(state, 200);
    expect(mobileCamps(state)).toHaveLength(1);
    expect(given(state).substrate).toBe(0);
  });

  it('is given what each of the three pumps costs', () => {
    const state = iceCleared(['fuelPlant', 'refinery']);
    for (const pump of PUMPS) {
      expect(given(state).substrate, pump).toBe(COSTS.waterPump.substrate);
      build(state, pump);
    }
    run(state, 0.1);
    expect(current(state)).toEqual(['outpostDestroyed']);
  });

  it.each([
    ['2', () => withCamp(['fuelPlant', 'refinery'])],
    ['4', () => iceCleared(['fuelPlant', 'refinery', ...PUMPS])],
  ])('is given the means to fight at goal %s', (_, make) => {
    const state = make();
    run(state, 0.1);
    if (buildings(state, 'blue', 'waterPump').length === 0) {
      expect(given(state).substrate).toBe(COSTS.waterPump.substrate);
      build(state, 'pump1');
    }
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    const [barracks] = build(state, 'barracks') as [Building];
    // From here on the pumps bring in enough for one squad after the other.
    poor(state);
    run(state, 90);
    expect(state.resources.blue.water).toBeGreaterThanOrEqual(UNITS.rocketInfantry.water);
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: barracks.id, unitType: 'rocketInfantry' },
    ]);
    // Without the packs, which would meet the squad.
    for (let i = 0; i < 20; i++) {
      run(state, 1);
      destroy(nippers(state));
    }
    expect(unitsOf(state, 'blue', 'rocketInfantry')).toHaveLength(1);
  });

  it('is given nothing while there is somebody to fight', () => {
    const state = withCamp(['fuelPlant']);
    createUnit(state, 'rifleInfantry', 'blue', 35.5, 27.5);
    expect(given(state).substrate).toBe(0);
  });
});

describe('playing The dark edge with orders (AC-ENC-001.8)', () => {
  /** What only happens to somebody who does worse, or who hijacks the pump. */
  const NOT_HEARD = ['campTooFar', 'pumpLost', 'pumpHijacked'];

  it.each([
    ['normal', DARK_EDGE, 4, ['enemyPumpSeen', 'firstRaidSetOut']],
    ['harder', DARK_EDGE_HARDER, 6, ['slabSeen', 'slabProvoked']],
  ] as const)('wins the %s version, and hears the messages', (_, scenario, forIce, silent) => {
    const ticks = secondsToTicks(25 * 60);
    const state = playDarkEdge(scenario, { forIce, forOutpost: 12, ticks });
    expect(state.result?.outcome).toBe('won');
    expect(state.bonuses).toEqual([]);
    const minutes = (state.result?.ticks ?? NaN) / secondsToTicks(60);
    // Somebody who gives perfect orders needs less than the 15 to 20 minutes (AC-ENC-001.3).
    expect(minutes).toBeGreaterThan(8);
    expect(minutes).toBeLessThan(20);
    const quiet: readonly string[] = [...NOT_HEARD, ...silent];
    for (const { when, onLoss } of DIALOGUE.darkEdge.radio) {
      if (!onLoss && !quiet.includes(when)) expect(at(state, when), when).not.toBeNull();
    }
  });
});
