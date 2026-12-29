import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks } from '../clock';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { CAMP_MARK, middleOfSettlement, SETTLEMENTS } from '../map/asset-recovery-map';
import { createMission, type MissionState, tick } from '../mission';
import { ASSET_RECOVERY } from '../scenarios/asset-recovery';
import { canMakeInWar } from '../scenarios/encirclement';
import { SCENARIOS } from '../scenarios/scenario';
import { playAssetRecovery } from '../testing/asset-recovery-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, settle, type Unit } from '../units/unit';
import { endOwnWay } from '../units/workers';
import { type BuildingType, VALUES } from '../values';
import { guardsOfSettlement } from './asset-recovery';
import { DIALOGUE } from './dialogue';
import { CAMP_GUARDS } from './shinsei-camp';

const { assetRecovery, encirclement, units: UNITS, buildings: COSTS } = VALUES;
const [WEST, SOUTH, EAST] = SETTLEMENTS;
type Settlement = (typeof SETTLEMENTS)[number];

const start = () => createMission({ scenario: ASSET_RECOVERY, seed: 1 });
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
const placeOf = ({ x, y }: { x: number; y: number }) => ({ x, y });

/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) {
    expect(countOf(units, type), type).toBe(count);
  }
}

/** The group that lives in a settlement. */
function groupOf(state: MissionState, { home }: Settlement): Unit {
  const group = state.units.find(
    ({ workers }) => workers?.home.x === home.x + 0.5 && workers.home.y === home.y + 0.5,
  );
  if (!group) throw new Error('that group is gone');
  return group;
}

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  centre: ['campCentre', 17, 40],
  fuelPlant: ['fuelPlant', 13, 39],
  refinery: ['substrateRefinery', 13, 43],
  factory: ['vehicleFactory', 18, 45],
  barracks: ['barracks', 21, 37],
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

/**
 * Nobody but the workers, and no turret. The player has these buildings, or else the mobile camp, without
 * which the mission is lost.
 */
function withoutGuards(...places: Place[]): MissionState {
  const state = start();
  state.units = state.units.filter(
    ({ workers, type }) => workers || (places.length === 0 && type === 'mobileCamp'),
  );
  destroy(buildings(state, 'green', 'gunTurret'));
  build(state, ...places);
  tick(state);
  return state;
}
const withCamp = (...places: Place[]) => withoutGuards('centre', ...places);

/** Has the player see a settlement, by somebody who is gone right after. */
function find(state: MissionState, { houses }: Settlement): void {
  const scout = createUnit(state, 'scoutVehicle', 'blue', houses.x - 7.5, houses.y + 3.5);
  tick(state);
  state.units.splice(state.units.indexOf(scout), 1);
  tick(state);
}

/** Has one side take a group, with somebody beside it who is gone right after. */
function take(state: MissionState, group: Unit, faction: 'blue' | 'green' = 'blue'): void {
  const type = faction === 'blue' ? 'rifleInfantry' : 'augmentedTrooper';
  const soldier = createUnit(state, type, faction, group.x + 1, group.y);
  soldier.health = 1e9;
  for (let left = secondsToTicks(10); left > 0 && group.faction !== faction; left--) {
    Object.assign(soldier, { x: group.x + 1, y: group.y });
    tick(state);
  }
  expect(group.faction).toBe(faction);
  state.units.splice(state.units.indexOf(soldier), 1);
}

/** Puts a group at the door of the camp centre, where it goes in. */
function bringIn(state: MissionState, settlement: Settlement): void {
  const group = groupOf(state, settlement);
  if (group.faction !== 'blue') take(state, group);
  const [camp] = buildings(state, 'blue', 'campCentre') as [Building];
  const { x, y } = middleOf(camp);
  Object.assign(group, { x: x + 2.5, y });
  runTicks(state, 2);
  expect(state.units).not.toContain(group);
}

/** All settlements found and all groups safe, so that the last attack comes. */
function allBack(...places: Place[]): MissionState {
  const state = withCamp(...places);
  for (const settlement of SETTLEMENTS) {
    find(state, settlement);
    bringIn(state, settlement);
  }
  tick(state);
  expect(at(state, 'groupsBack')).not.toBeNull();
  return state;
}

/** Runs until some seconds after something happened, or to the tick before. */
function runTo(state: MissionState, name: string, seconds: number, ticksMore = 0): void {
  const since = at(state, name);
  if (since === null || since === undefined) throw new Error(`${name} did not happen`);
  runTicks(state, since + secondsToTicks(seconds) + ticksMore - state.tick);
}

describe('the start of Asset recovery (REQ-WAR-006)', () => {
  it('can be opened by its name, and has the units and what can be made (AC-WAR-005.2)', () => {
    expect(SCENARIOS['assetRecovery']).toBe(ASSET_RECOVERY);
    const state = start();
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
      'scoutVehicle',
    ]);
    expect(state.missionNumber).toBe(7);
    expect(state.canMake).toEqual(canMakeInWar(7));
    expect(state.canMake?.units).toContain('shieldCarrier');
    expect(state.resources.blue).toEqual(assetRecovery.start);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.assetRecovery;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it.each([
    ['west', guardsOfSettlement(WEST), [2, 0, 0, 0], 0],
    ['south', guardsOfSettlement(SOUTH), [2, 1, 1, 0], 0],
    ['east', guardsOfSettlement(EAST), [3, 1, 2, 1], 1],
    ['camp', CAMP_GUARDS, [3, 2, 2, 2], 2],
  ])('has the guards in values.md, %s (AC-WAR-006.5)', (_, group, counts, turrets) => {
    const state = start();
    const guards = state.units.filter(({ guardPost }) => guardPost?.group === group);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank'];
    expect(types.map((type) => countOf(guards, type))).toEqual(counts);
    const guns = buildingsOfOutpost(state, group).filter(({ type }) => type === 'gunTurret');
    expect(guns).toHaveLength(turrets);
  });

  it('has a group of Shinsei beside each settlement', () => {
    const state = start();
    expect(state.units.filter(({ workers }) => workers)).toHaveLength(3);
    for (const settlement of SETTLEMENTS) expect(groupOf(state, settlement).faction).toBe('green');
    expect(state.workersGoBack).toBe(false);
  });

  it('has the buildings of the camp (AC-WAR-006.8), with the fuel for all of them', () => {
    const state = start();
    const types = buildingsOfOutpost(state, CAMP_GUARDS).map(({ type }) => type);
    expect(types.sort()).toEqual([
      'barracks',
      'campCentre',
      'fuelPlant',
      'fuelPlant',
      'fuelPlant',
      'geneClinic',
      'gunTurret',
      'gunTurret',
      'vehicleFactory',
    ]);
    expect(workingClinics(state)).toHaveLength(1);
  });

  it('has flares that only cut fuel (AC-WAR-006.2)', () => {
    const state = withCamp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 20.5, 36.5);
    run(state, assetRecovery.firstFlare - 1);
    expect(flareStatus(state).phase).toBe('none');
    run(state, VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    expect(squad.health).toBe(UNITS.rifleInfantry.health);
  });
});

describe('finding the settlements (AC-WAR-006.3)', () => {
  it('comes after the camp, counts them, and has no mark at first', () => {
    const state = withoutGuards();
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['settlementsFound']);
    expect(goal(state, 'settlementsFound')).toMatchObject({
      place: null,
      otherPlaces: [],
      count: { now: 0, needed: 3 },
    });
    expect(at(state, 'firstSettlementSeen')).toBeNull();
    [EAST, WEST].forEach((settlement, index) => {
      find(state, settlement);
      expect(goal(state, 'settlementsFound')?.count?.now).toBe(index + 1);
    });
    expect(at(state, 'firstSettlementSeen')).not.toBeNull();
    find(state, SOUTH);
    expect(current(state)).toEqual(['groupsBack']);
  });

  it('counts one that was seen before the camp stands', () => {
    const state = withoutGuards();
    find(state, WEST);
    build(state, 'centre');
    tick(state);
    expect(goal(state, 'settlementsFound')?.count?.now).toBe(1);
  });

  it('is done at once when all three were', () => {
    const state = withoutGuards();
    for (const settlement of SETTLEMENTS) find(state, settlement);
    expect(current(state)).toEqual(['campDeployed']);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['groupsBack']);
    run(state, assetRecovery.markDelay + 1);
    expect(at(state, 'settlementsTraced')).toBeNull();
  });

  it('marks those that are left after a time', () => {
    const state = withCamp();
    find(state, SOUTH);
    runTo(state, 'campDeployed', assetRecovery.markDelay, -1);
    expect(goal(state, 'settlementsFound')?.place).toBeNull();
    runTicks(state, 2);
    expect(at(state, 'settlementsTraced')).not.toBeNull();
    expect(goal(state, 'settlementsFound')).toMatchObject({
      place: middleOfSettlement(WEST),
      otherPlaces: [middleOfSettlement(EAST)],
    });
    find(state, WEST);
    expect(goal(state, 'settlementsFound')).toMatchObject({
      place: middleOfSettlement(EAST),
      otherPlaces: [],
      count: { now: 2, needed: 3 },
    });
  });
});

describe('bringing the workers back (AC-WAR-006.5, AC-WAR-006.6)', () => {
  it('counts groups that are safe before all settlements are found', () => {
    const state = withCamp();
    find(state, WEST);
    bringIn(state, WEST);
    expect(at(state, 'firstGroupJoined')).not.toBeNull();
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
    expect(current(state)).toEqual(['settlementsFound']);
    find(state, SOUTH);
    find(state, EAST);
    expect(goal(state, 'groupsBack')?.count).toEqual({ now: 1, needed: 3 });
    expect(at(state, 'secondGroupSafe')).toBeNull();
    bringIn(state, EAST);
    expect(goal(state, 'groupsBack')?.count?.now).toBe(2);
    expect(at(state, 'secondGroupSafe')).not.toBeNull();
    bringIn(state, SOUTH);
    expect(current(state)).toEqual(['lastAttackBeaten']);
  });

  it('leads to whoever has to be fetched, also to a group that was taken back', () => {
    const state = withCamp();
    for (const settlement of SETTLEMENTS) find(state, settlement);
    const [west, south, east] = SETTLEMENTS.map((one) => groupOf(state, one)) as [Unit, Unit, Unit];
    expect(goal(state, 'groupsBack')).toMatchObject({
      place: placeOf(west),
      otherPlaces: [placeOf(south), placeOf(east)],
    });
    take(state, west);
    run(state, 5);
    expect(goal(state, 'groupsBack')).toMatchObject({
      place: placeOf(south),
      otherPlaces: [placeOf(east)],
    });
    expect(at(state, 'groupTakenBack')).toBeNull();
    take(state, west, 'green');
    tick(state);
    expect(at(state, 'groupTakenBack')).not.toBeNull();
    // It walks home, and the mark goes with it.
    expect(goal(state, 'groupsBack')?.place).toEqual(placeOf(west));
    const before = placeOf(west);
    run(state, 1);
    expect(placeOf(west)).not.toEqual(before);
    expect(goal(state, 'groupsBack')?.place).toEqual(placeOf(west));
  });

  it('has a group that was taken back fetched again', () => {
    const state = withCamp();
    const west = groupOf(state, WEST);
    take(state, west);
    take(state, west, 'green');
    bringIn(state, WEST);
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
  });
});

describe('the units that come for a group (AC-WAR-006.7)', () => {
  const { forGroupDelay, forGroup } = assetRecovery;

  it('set out from the camp some time after it joined, once for each group, and go for it', () => {
    const state = withCamp();
    const east = groupOf(state, EAST);
    take(state, east);
    // It waits for somebody here instead of walking on.
    endOwnWay(east);
    settle(east);
    runTo(state, 'eastGroupJoined', forGroupDelay, -1);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'pursuersSetOut')).toBeNull();
    run(state, 3);
    expect(at(state, 'pursuersSetOut')).not.toBeNull();
    expectForce(raiders(state), forGroup);
    expect(raiders(state).every(({ x }) => x > 90)).toBe(true);
    expect(state.raids.active.map(({ targetId }) => targetId)).toEqual([east.id]);
    for (let left = secondsToTicks(90); left > 0 && east.faction === 'blue'; left--) tick(state);
    expect(east.faction).toBe('green');
    expect(at(state, 'groupTakenBack')).not.toBeNull();

    // Nobody comes again for the same one.
    destroy(raiders(state));
    take(state, east);
    run(state, forGroupDelay + 3);
    expect(state.raids.active).toEqual([]);
    // And others for another.
    take(state, groupOf(state, SOUTH));
    run(state, forGroupDelay + 3);
    expect(state.raids.active).toHaveLength(1);
  });

  it("go for the player's camp when it is safe by then, or gets there first", () => {
    const state = withCamp('fuelPlant');
    bringIn(state, WEST);
    run(state, forGroupDelay + 3);
    expectForce(raiders(state), forGroup);
    const own = buildings(state, 'blue').map(({ id }) => id);
    expect(own).toContain(state.raids.active[0]?.targetId);

    destroy(raiders(state));
    const south = groupOf(state, SOUTH);
    take(state, south);
    run(state, forGroupDelay + 3);
    expect(state.raids.active[0]?.targetId).toBe(south.id);
    bringIn(state, SOUTH);
    run(state, 1);
    expect(own).toContain(state.raids.active[0]?.targetId);
  });

  it('do not come without the barracks', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    tick(state);
    expect(at(state, 'barracksLost')).not.toBeNull();
    take(state, groupOf(state, WEST));
    run(state, forGroupDelay + 3);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'pursuersSetOut')).toBeNull();
  });
});

describe('the raids at the camp (AC-WAR-006.8)', () => {
  const { firstRaid, raidInterval, raid } = assetRecovery;

  it('come out of the camp 240 seconds after the camp centre stands, and then every 180', () => {
    const state = withCamp();
    for (const time of [firstRaid, firstRaid + raidInterval]) {
      runTo(state, 'campDeployed', time, -1);
      destroy(raiders(state));
      tick(state);
      expect(at(state, 'raidSent')).toBe(state.tick);
      run(state, 3);
      expectForce(raiders(state), raid);
      expect(raiders(state).every(({ x }) => x > 90)).toBe(true);
    }
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
  });

  it('end with the camp, which is no goal', () => {
    const state = withCamp();
    destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    run(state, firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    expect(current(state)).toEqual(['settlementsFound']);
  });
});

describe('the last attack (AC-WAR-006.10, AC-WAR-006.11)', () => {
  const { lastAttack, lastAttackDelay, firstRaid, forGroupDelay } = assetRecovery;
  const flatten = (state: MissionState) => destroy(buildingsOfOutpost(state, CAMP_GUARDS));

  it.each([
    ['standing', () => undefined],
    ['destroyed', flatten],
  ])("comes from the east edge with Shinsei's camp %s", (_, prepare) => {
    const state = allBack();
    prepare(state);
    runTo(state, 'groupsBack', lastAttackDelay, -1);
    expect(state.raids.active).toEqual([]);
    run(state, 2);
    expectForce(raiders(state), lastAttack);
    expect(raiders(state).every(({ x }) => x > 115)).toBe(true);
    const own = buildings(state, 'blue').map(({ id }) => id);
    expect(own).toContain(state.raids.active[0]?.targetId);
  });

  it('is larger than any raid', () => {
    const sizeOf = (force: object) =>
      Object.values(force).reduce((sum: number, count: number) => sum + count, 0);
    expect(sizeOf(lastAttack)).toBeGreaterThan(sizeOf(assetRecovery.raid));
    expect(sizeOf(lastAttack)).toBeGreaterThan(sizeOf(assetRecovery.forGroup));
  });

  it('ends the raids, and nobody sets out for a group any more', () => {
    const state = withCamp();
    runTo(state, 'campDeployed', firstRaid - 20);
    for (const settlement of SETTLEMENTS) take(state, groupOf(state, settlement));
    runTo(state, 'campDeployed', firstRaid - 1);
    for (const settlement of SETTLEMENTS) bringIn(state, settlement);
    tick(state);
    // Right before the first raid, and before anybody sets out for one of the groups.
    expect(at(state, 'groupsBack')).not.toBeNull();
    expect(at(state, 'raidSent')).toBeNull();
    runTo(state, 'groupsBack', lastAttackDelay, -1);
    expect(state.tick).toBeGreaterThan(
      secondsToTicks(firstRaid) + (at(state, 'campDeployed') ?? 0),
    );
    expect(at(state, 'raidSent')).toBeNull();
    for (const { name } of SETTLEMENTS) {
      const joined = at(state, `${name}GroupJoined`) ?? Infinity;
      expect(state.tick, name).toBeGreaterThan(joined + secondsToTicks(forGroupDelay));
      expect(at(state, `${name}GroupPursued`), name).toBeNull();
    }
    expect(state.raids.active).toEqual([]);
  });

  it('wins the mission once all of it is destroyed, whoever else is left', () => {
    const state = withCamp();
    take(state, groupOf(state, EAST));
    // Those who came for the first group are still there.
    run(state, forGroupDelay + 3);
    const early = raiders(state);
    expect(early.length).toBeGreaterThan(0);
    for (const settlement of SETTLEMENTS) {
      find(state, settlement);
      bringIn(state, settlement);
    }
    tick(state);
    runTo(state, 'groupsBack', lastAttackDelay, 40);
    const last = raiders(state).filter((unit) => !early.includes(unit));
    expectForce(last, lastAttack);
    destroy(last.slice(1));
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
    destroy(last);
    run(state, 0.2);
    expect(raiders(state).length).toBeGreaterThan(0);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
    // Nothing loses it any more.
    destroy(state.buildings);
    run(state, VALUES.story.lastWords);
    expect(at(state, 'missionLost')).toBeNull();
    expect(state.result?.outcome).toBe('won');
  });

  it('comes while the only camp centre is still rising', () => {
    const state = allBack();
    runTo(state, 'groupsBack', lastAttackDelay, -5);
    // Or the mission is lost before the next one is placed.
    createUnit(state, 'mobileCamp', 'blue', 9.5, 42.5);
    destroy(buildings(state, 'blue'));
    tick(state);
    const [type, x, y] = PLACES.centre;
    const camp = placeBuilding(state, type, 'blue', x, y, { finished: false });
    state.units = state.units.filter(({ faction }) => faction !== 'blue');
    run(state, 2);
    expect(camp.finished).toBe(false);
    expect(raiders(state).length).toBeGreaterThan(0);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
    // Those who found no room at the edge come once the others have somewhere to go.
    run(state, COSTS.campCentre.buildTime + 2);
    expectForce(raiders(state), lastAttack);
    expect(state.raids.active[0]?.targetId).toBe(camp.id);
  });

  it('is not beaten before it has come', () => {
    const state = allBack();
    runTo(state, 'groupsBack', lastAttackDelay, -1);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
  });

  it('is spoken of when it is seen, and not for those of the camp', () => {
    const state = withCamp();
    const watch = () => {
      const [one] = raiders(state) as [Unit];
      const scout = createUnit(state, 'scoutVehicle', 'blue', one.x - 3, one.y);
      scout.health = 1e9;
      run(state, 0.1);
      state.units.splice(state.units.indexOf(scout), 1);
    };
    bringIn(state, WEST);
    run(state, forGroupDelay + 3);
    watch();
    expect(at(state, 'lastAttackSeen')).toBeNull();
    destroy(raiders(state));
    for (const settlement of [SOUTH, EAST]) bringIn(state, settlement);
    for (const settlement of SETTLEMENTS) find(state, settlement);
    runTo(state, 'groupsBack', lastAttackDelay, 40);
    watch();
    expect(at(state, 'lastAttackSeen')).not.toBeNull();
  });

  it('can be beaten without a camp centre, while the player has a mobile camp', () => {
    const state = allBack();
    createUnit(state, 'mobileCamp', 'blue', 9.5, 42.5);
    destroy(buildings(state, 'blue'));
    run(state, 0.1);
    expect(at(state, 'centreLostDefending')).not.toBeNull();
    expect(at(state, 'centreLostBringingBack')).toBeNull();
    runTo(state, 'groupsBack', lastAttackDelay, 40);
    expectForce(raiders(state), lastAttack);
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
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

  it('has a group on its way wait for another camp centre, and then go there', () => {
    const state = withCamp();
    for (const settlement of SETTLEMENTS) find(state, settlement);
    destroy(buildings(state, 'green', 'barracks'));
    createUnit(state, 'mobileCamp', 'blue', 30.5, 42.5);
    const west = groupOf(state, WEST);
    take(state, west);
    run(state, 2);
    destroy(buildings(state, 'blue', 'campCentre'));
    run(state, 0.5);
    expect(at(state, 'centreLostBringingBack')).not.toBeNull();
    const waiting = placeOf(west);
    run(state, 3);
    expect(placeOf(west)).toEqual(waiting);
    expect(state.result).toBeUndefined();
    build(state, 'centre');
    run(state, 60);
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
  });

  it('is given what it takes to have somebody who can fight, in every goal after the first', () => {
    const state = withCamp();
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build(state, 'fuelPlant', 'refinery');
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build(state, 'barracks');
    for (const settlement of SETTLEMENTS) find(state, settlement);
    expect(current(state)).toEqual(['groupsBack']);
    // There is no pump, so nothing else brings in water.
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);
    createUnit(state, 'rifleInfantry', 'blue', 20.5, 36.5);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });

    const attacked = allBack('fuelPlant', 'refinery', 'barracks');
    expect(given(attacked).water).toBe(UNITS.rocketInfantry.water);
  });
});

describe('Asset recovery, played to its end (AC-WAR-005.1, AC-WAR-005.5)', () => {
  it('is won by somebody who knows it, without research, boosts or hub buildings', () => {
    const minutes = secondsToTicks(60);
    const seen = new Set<string>();
    const state = playAssetRecovery({ tanks: [2, 5, 8], ticks: 20 * minutes }, ({ events }) => {
      for (const event of events) if (event.type === 'happened') seen.add(event.name);
    });
    expect(state.result?.outcome).toBe('won');
    // A script needs a good part less than a player, and this one knows where the settlements are.
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(9);
    expect(length).toBeLessThan(14);
    expect(at(state, 'newMeansOffered')).toBeNull();
    for (const name of [
      'firstPackSeen',
      'firstRaidSetOut',
      'pursuersSetOut',
      'shieldCarrierOffered',
      'lastAttackSeen',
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
