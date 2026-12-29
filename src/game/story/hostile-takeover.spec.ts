import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { CAMP_MARK, DEPOSITS } from '../map/hostile-takeover-map';
import { createMission, type MissionState, tick } from '../mission';
import { WAR_CAN_MAKE } from '../scenarios/encirclement';
import { HOSTILE_TAKEOVER } from '../scenarios/hostile-takeover';
import { SCENARIOS } from '../scenarios/scenario';
import { playHostileTakeover } from '../testing/hostile-takeover-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { guardsOfPump } from './hostile-takeover';
import { CAMP_GUARDS } from './shinsei-camp';

const { hostileTakeover, encirclement, buildings: COSTS, units: UNITS } = VALUES;
const [WEST, MIDDLE, EAST] = DEPOSITS;
type Deposit = (typeof DEPOSITS)[number];

const start = () => createMission({ scenario: HOSTILE_TAKEOVER, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string, type?: string): Unit[] =>
  units.filter((unit) => unit.faction === faction && (!type || unit.type === type));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const strengthen = (ones: readonly (Unit | Building)[]) =>
  ones.forEach((one) => (one.health = 1e9));
/** The units of the raids that are on their way. */
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};
const pumpOn = (state: MissionState, { pump }: Deposit) =>
  state.buildings.find(
    ({ type, x, y }) => type === 'waterPump' && x === pump.x && y === pump.y,
  ) as Building;

function runUntil(state: MissionState, name: string): void {
  for (let left = secondsToTicks(120); left > 0 && at(state, name) === null; left--) tick(state);
  expect(at(state, name), name).not.toBeNull();
}

/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object, what = '') {
  for (const [type, count] of Object.entries(force)) {
    expect(countOf(units, type), `${what} ${type}`).toBe(count);
  }
}

/** How many units a force has. */
const countOfForce = (force: object) =>
  Object.values(force).reduce((sum: number, count: number) => sum + count, 0);

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  centre: ['campCentre', 16, 29],
  fuelPlant: ['fuelPlant', 12, 26],
  secondPlant: ['fuelPlant', 9, 27],
  refinery: ['substrateRefinery', 12, 30],
  factory: ['vehicleFactory', 18, 25],
  barracks: ['barracks', 19, 34],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;

/** Adds finished buildings. */
const build = (state: MissionState, ...places: Place[]) =>
  places.forEach((place) => {
    const [type, x, y] = PLACES[place];
    placeBuilding(state, type, 'blue', x, y, { finished: true });
  });

/** A camp of these buildings, which nobody destroys, and without the units of the start. */
function withCamp(...places: Place[]): MissionState {
  const state = start();
  state.units = state.units.filter(({ faction }) => faction !== 'blue');
  build(state, 'centre', ...places);
  strengthen(buildings(state, 'blue'));
  tick(state);
  return state;
}

/** The same with nobody left of those who guard Shinsei's places, and no turret. */
function withoutGuards(...places: Place[]): MissionState {
  const state = withCamp(...places);
  state.units = [];
  destroy(buildings(state, 'green', 'gunTurret'));
  tick(state);
  return state;
}

/** Has a repair bot take over a pump. */
function hijack(state: MissionState, target: Building): void {
  const { x, y } = middleOf(target);
  const bot = createUnit(state, 'repairBot', 'blue', x, y + 2.5);
  tick(state);
  tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: target.id }]);
  for (let left = secondsToTicks(VALUES.hijack.time + 3); left > 0; left--) {
    if (target.faction === 'blue') return;
    tick(state);
  }
  throw new Error(`the ${target.type} was not hijacked`);
}
const hijackPump = (state: MissionState, deposit: Deposit) => hijack(state, pumpOn(state, deposit));

/** The player's own pump, where one of Shinsei's was. */
function replacePump(state: MissionState, deposit: Deposit, finished = true): Building {
  destroy([pumpOn(state, deposit)]);
  tick(state);
  const { x, y } = deposit.pump;
  return placeBuilding(state, 'waterPump', 'blue', x, y, { finished });
}

/** All three pumps taken, so that the counter-attack comes. */
function allTaken(...places: Place[]): MissionState {
  const state = withoutGuards('factory', ...places);
  for (const deposit of DEPOSITS) hijackPump(state, deposit);
  tick(state);
  expect(at(state, 'pumpsTaken')).not.toBeNull();
  return state;
}

describe('the start of Hostile takeover (REQ-WAR-002)', () => {
  it('can be opened by its name, and has the units and what can be made', () => {
    expect(SCENARIOS['hostileTakeover']).toBe(HOSTILE_TAKEOVER);
    const own = unitsOf(start(), 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    expect(start().canMake).toEqual(WAR_CAN_MAKE);
    expect(start().resources.blue).toEqual(hostileTakeover.start);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.hostileTakeover;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it.each([
    ['west', guardsOfPump(WEST), [2, 0, 0, 0]],
    ['middle', guardsOfPump(MIDDLE), [2, 1, 2, 0]],
    ['east', guardsOfPump(EAST), [3, 1, 2, 1]],
    ['camp', CAMP_GUARDS, [3, 2, 2, 2]],
  ])('has the guards in values.md, %s (AC-WAR-002.3)', (_, group, counts) => {
    const guards = start().units.filter(({ guardPost }) => guardPost?.group === group);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank'];
    expect(types.map((type) => countOf(guards, type))).toEqual(counts);
  });

  it('has the buildings of the camp (AC-WAR-002.7), with the fuel for all of them', () => {
    const state = withCamp();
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

  it('has flares that only cut fuel (AC-WAR-002.2)', () => {
    const state = withCamp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 20.5, 28.5);
    run(state, hostileTakeover.firstFlare - 1);
    expect(flareStatus(state).phase).toBe('none');
    run(state, VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    expect(squad.health).toBe(UNITS.rifleInfantry.health);
  });
});

describe('the goals (AC-WAR-002.1)', () => {
  it('start with a camp and a vehicle factory', () => {
    const state = start();
    tick(state);
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['factoryBuilt']);
    build(state, 'factory');
    tick(state);
    expect(current(state)).toEqual(['pumpsTaken']);
    const pumps = DEPOSITS.map((deposit) => middleOf(pumpOn(state, deposit)));
    expect(goal(state, 'pumpsTaken')).toMatchObject({
      place: pumps[0],
      otherPlaces: pumps.slice(1),
      count: { now: 0, needed: 3 },
    });
  });

  it('is lost when no camp is left', () => {
    const state = start();
    tick(state);
    destroy(unitsOf(state, 'blue', 'mobileCamp'));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'missionLost')).toBe(state.tick);
  });
});

describe('the three pumps (AC-WAR-002.3, AC-WAR-002.5)', () => {
  it('are taken one after another in any order, and bring water at once (AC-WAR-002.6)', () => {
    const state = withoutGuards('factory', 'fuelPlant', 'secondPlant');
    [EAST, WEST, MIDDLE].forEach((deposit, index) => {
      state.resources.blue.water = 0;
      hijackPump(state, deposit);
      expect(at(state, `${deposit.name}PumpHijacked`), deposit.name).not.toBeNull();
      if (index < 2) expect(goal(state, 'pumpsTaken')?.count?.now).toBe(index + 1);
      run(state, 2);
      expect(state.resources.blue.water).toBeGreaterThan(0);
    });
    expect(current(state)).toEqual(['counterAttackBeaten']);
  });

  it('count when they are constructed, once they are finished', () => {
    const state = withoutGuards('factory');
    const pump = replacePump(state, WEST, false);
    run(state, 0.1);
    expect(goal(state, 'pumpsTaken')?.count?.now).toBe(0);
    pump.finished = true;
    tick(state);
    expect(goal(state, 'pumpsTaken')?.count?.now).toBe(1);
  });

  it('count once for each deposit', () => {
    const state = withoutGuards('factory');
    replacePump(state, WEST);
    const { x, y } = WEST.pump;
    placeBuilding(state, 'waterPump', 'blue', x + 2, y, { finished: true });
    tick(state);
    expect(goal(state, 'pumpsTaken')?.count?.now).toBe(1);
  });

  it('can be destroyed and replaced, and all three have to stand at the same time', () => {
    const state = withoutGuards('factory');
    hijackPump(state, WEST);
    hijackPump(state, MIDDLE);
    destroy([pumpOn(state, WEST)]);
    run(state, 0.1);
    expect(at(state, 'pumpLost')).not.toBeNull();
    expect(state.result).toBeUndefined();
    expect(goal(state, 'pumpsTaken')).toMatchObject({
      count: { now: 1, needed: 3 },
      place: middleOf({ type: 'waterPump', ...WEST.pump }),
    });
    hijackPump(state, EAST);
    run(state, 0.1);
    expect(current(state)).toEqual(['pumpsTaken']);
    const { x, y } = WEST.pump;
    placeBuilding(state, 'waterPump', 'blue', x, y, { finished: true });
    run(state, 0.1);
    expect(current(state)).toEqual(['counterAttackBeaten']);
  });

  it('count when all were taken before the factory stands, and nobody counter-attacks before', () => {
    const state = withoutGuards();
    for (const deposit of DEPOSITS) hijackPump(state, deposit);
    // Longer than the first wave would take, and shorter than the first raid.
    run(state, 65);
    expect(current(state)).toEqual(['factoryBuilt']);
    expect(at(state, 'firstWaveSetOut')).toBeNull();
    strengthen(buildings(state, 'blue'));
    build(state, 'factory');
    run(state, 0.2);
    expect(current(state)).toEqual(['counterAttackBeaten']);
  });

  it('speaks of the last repair bot', () => {
    const state = withoutGuards('factory');
    hijackPump(state, WEST);
    run(state, 0.1);
    // Used up, and not destroyed.
    expect(at(state, 'lastBotLost')).toBeNull();
    const bot = createUnit(state, 'repairBot', 'blue', 20.5, 28.5);
    tick(state);
    destroy([bot]);
    run(state, 0.1);
    expect(at(state, 'lastBotLost')).not.toBeNull();
  });
});

describe('the pumps that are to be spared (AC-WAR-002.4)', () => {
  it('are not fired at, neither by themselves nor on an order, which is refused', () => {
    const state = withoutGuards();
    const pump = pumpOn(state, WEST);
    const { x, y } = middleOf(pump);
    const tank = createUnit(state, 'mainTank', 'blue', x, y + 3);
    run(state, 5);
    const attack: Command = {
      type: 'attack',
      faction: 'blue',
      unitIds: [tank.id],
      targetId: pump.id,
    };
    tick(state, [attack]);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'attackRefused', buildingType: 'waterPump' }),
    );
    run(state, 5);
    expect(pump.health).toBe(COSTS.waterPump.health);
  });

  it('are the only buildings of theirs that are', () => {
    const state = withoutGuards();
    const [clinic] = buildings(state, 'green', 'geneClinic') as [Building];
    const { x, y } = middleOf(clinic);
    createUnit(state, 'mainTank', 'blue', x, y - 3);
    run(state, 5);
    expect(clinic.health).toBeLessThan(COSTS.geneClinic.health);
  });
});

describe('the units that come for a pump (AC-WAR-002.6)', () => {
  it.each(DEPOSITS.map((deposit) => [deposit.name, deposit] as const))(
    'set out from the camp some time after the %s one was hijacked, and destroy it',
    (name, deposit) => {
      const state = withoutGuards('factory');
      hijackPump(state, deposit);
      const pump = pumpOn(state, deposit);
      const since = at(state, `${name}PumpHijacked`) as number;
      runTicks(state, since + secondsToTicks(hostileTakeover.takeBackDelay) - state.tick - 1);
      expect(state.raids.active).toEqual([]);
      run(state, 3);
      expectForce(raiders(state), hostileTakeover.takeBack);
      expect(raiders(state).every(({ x }) => x > 75)).toBe(true);
      expect(state.raids.active.every(({ targetId }) => targetId === pump.id)).toBe(true);
      run(state, 60);
      expect(state.buildings).not.toContain(pump);
      expect(at(state, 'pumpLost')).not.toBeNull();
    },
  );

  it('come after each hijacking', () => {
    const state = withoutGuards('factory');
    hijackPump(state, WEST);
    hijackPump(state, MIDDLE);
    run(state, hostileTakeover.takeBackDelay + 3);
    expect(state.raids.active).toHaveLength(2);
  });

  it('do not come for a pump that the player constructed, or that is gone', () => {
    const state = withoutGuards('factory');
    replacePump(state, WEST);
    hijackPump(state, MIDDLE);
    destroy([pumpOn(state, MIDDLE)]);
    run(state, hostileTakeover.takeBackDelay + 5);
    expect(state.raids.active).toEqual([]);
  });

  it('do not come for a pump that the player constructed where the hijacked one was', () => {
    const state = withoutGuards('factory', 'fuelPlant', 'secondPlant', 'refinery');
    hijackPump(state, WEST);
    destroy([pumpOn(state, WEST)]);
    tick(state);
    const { x, y } = WEST.pump;
    const centre = placeBuilding(state, 'campCentre', 'blue', x - 3, y + 4, { finished: true });
    tick(state);
    state.resources.blue.substrate = 1000;
    tick(state, [{ type: 'construct', faction: 'blue', buildingType: 'waterPump', x, y }]);
    run(state, COSTS.waterPump.buildTime * 2);
    expect(pumpOn(state, WEST)).toMatchObject({ finished: true, campId: centre.id });
    run(state, hostileTakeover.takeBackDelay);
    expect(at(state, 'westPumpVisited')).not.toBeNull();
    expect(state.raids.active).toEqual([]);
  });

  it('do not come once the camp has no barracks', () => {
    const state = withoutGuards('factory');
    hijackPump(state, WEST);
    destroy(buildings(state, 'green', 'barracks'));
    run(state, hostileTakeover.takeBackDelay + 5);
    expect(raiders(state)).toEqual([]);
  });
});

describe('the raids at the camp (AC-WAR-002.7, AC-WAR-002.8)', () => {
  const { firstRaid, raidInterval, raid } = hostileTakeover;
  /** The units of a raid shortly after it set out, with all before it destroyed. */
  function raidersOf(state: MissionState, number: number): Unit[] {
    const since = at(state, 'campDeployed') as number;
    const due = since + secondsToTicks(firstRaid + (number - 1) * raidInterval);
    while (state.tick < due - 1) {
      tick(state);
      if (state.tick % 100 === 0) destroy(raiders(state));
    }
    destroy(raiders(state));
    tick(state);
    expect(at(state, 'raidSent')).toBe(state.tick);
    run(state, 3);
    return raiders(state);
  }
  const mutations = (units: Unit[]) => units.map(({ living }) => living?.mutations.length ?? null);

  it('come out of the camp 240 seconds after the camp centre stands, and then every 180', () => {
    const state = withoutGuards();
    const units = raidersOf(state, 1);
    expectForce(units, raid);
    expect(units.every(({ x }) => x > 75)).toBe(true);
    expectForce(raidersOf(state, 2), raid);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
  });

  it('go for the camp', () => {
    const state = withoutGuards('fuelPlant');
    raidersOf(state, 1);
    run(state, 75);
    expect(buildings(state, 'blue').some(({ health }) => health < 1e9)).toBe(true);
  });

  it('have one mutation for each living unit from the third on', () => {
    const state = withoutGuards();
    // The rocket infantry is living too (AC-UNT-013.1).
    const living = countOfForce(raid);
    for (const number of [1, 2, 3, 4]) {
      const found = mutations(raidersOf(state, number)).filter((count) => count !== null);
      expect(found, `raid ${number}`).toEqual(Array(living).fill(number < 3 ? 0 : 1));
    }
  });

  it.each([
    [
      'hijacked',
      (state: MissionState) =>
        hijack(state, buildings(state, 'green', 'geneClinic')[0] as Building),
    ],
    ['destroyed', (state: MissionState) => destroy(buildings(state, 'green', 'geneClinic'))],
    ['without fuel', (state: MissionState) => destroy(buildings(state, 'green', 'fuelPlant'))],
  ])('have none once the clinic is %s', (_, stop) => {
    const state = withoutGuards();
    stop(state);
    tick(state);
    expect(workingClinics(state)).toEqual([]);
    const units = raidersOf(state, 3);
    expectForce(units, raid);
    expect(mutations(units).filter((count) => count !== null && count > 0)).toEqual([]);
  });

  it('end with the camp', () => {
    const state = withoutGuards();
    destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    run(state, 0.1);
    expect(at(state, 'shinseiCentreDestroyed')).not.toBeNull();
    run(state, firstRaid + raidInterval + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    // Destroying it is no goal.
    expect(current(state)).toEqual(['factoryBuilt']);
  });
});

describe('the counter-attack (AC-WAR-002.9)', () => {
  const { waveTimes, wave } = hostileTakeover;
  /** Lets both waves set out, and gives the units of each as they were then. */
  function bothWaves(state: MissionState): Unit[][] {
    const since = at(state, 'pumpsTaken') as number;
    return waveTimes.map((time) => {
      runTicks(state, since + secondsToTicks(time) - state.tick - 1);
      destroy(raiders(state));
      run(state, 3);
      return raiders(state).map((unit) => ({ ...unit }));
    });
  }

  it.each([
    ['with the camp', () => allTaken()],
    [
      'without it',
      () => {
        const state = allTaken();
        destroy(buildingsOfOutpost(state, CAMP_GUARDS));
        return state;
      },
    ],
  ])('comes in two waves from the east edge, %s', (_, make) => {
    const state = make();
    for (const units of bothWaves(state)) {
      expectForce(units, wave);
      expect(units.every(({ x }) => x > 90)).toBe(true);
    }
  });

  it('is beaten when both have come and nobody of them is left', () => {
    const state = allTaken();
    const since = at(state, 'pumpsTaken') as number;
    destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    runTicks(state, since + secondsToTicks((waveTimes[0] as number) + 5) - state.tick);
    destroy(raiders(state));
    run(state, 1);
    expect(at(state, 'counterAttackBeaten')).toBeNull();
    runTicks(state, since + secondsToTicks((waveTimes[1] as number) + 5) - state.tick);
    expect(at(state, 'counterAttackBeaten')).toBeNull();
    destroy(raiders(state).slice(1));
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).toBeNull();
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).not.toBeNull();
    // Nothing loses it any more.
    destroy(state.buildings);
    run(state, VALUES.story.lastWords);
    expect(at(state, 'missionLost')).toBeNull();
    expect(state.result?.outcome).toBe('won');
  });

  it('does not wait for raids of the camp that are still there', () => {
    const state = allTaken();
    bothWaves(state);
    sendExtra(state);
    const waves = state.raids.active.filter(({ entry }) => entry && 'edge' in entry.source);
    const ids = waves.flatMap(({ unitIds }) => unitIds);
    destroy(state.units.filter(({ id }) => ids.includes(id)));
    run(state, 0.2);
    expect(raiders(state).length).toBeGreaterThan(0);
    expect(at(state, 'counterAttackBeaten')).not.toBeNull();
  });

  it('can be beaten when the pumps are lost during it', () => {
    const state = allTaken();
    destroy(buildings(state, 'blue', 'waterPump'));
    bothWaves(state);
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).not.toBeNull();
    expect(at(state, 'pumpLost')).toBeNull();
  });

  it('comes for a player who has only a mobile camp, and is not beaten without a fight', () => {
    const state = allTaken();
    createUnit(state, 'mobileCamp', 'blue', 20.5, 40.5);
    destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    destroy(buildings(state, 'blue'));
    for (const units of bothWaves(state)) expectForce(units, wave);
    build(state, 'centre');
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).toBeNull();
  });

  it('ends the raids and the flares once it is beaten, and not before', () => {
    const state = allTaken();
    const story = state.story as NonNullable<MissionState['story']>;
    const { firstRaid, firstFlare } = hostileTakeover;
    const { radarWarning, warning } = VALUES.flares;
    /** Has a raid due and then a flare, and tells whether they come. */
    const haveDue = () => {
      const due = (time: number) => {
        story.happened['campDeployed'] = state.tick - secondsToTicks(time) + 1;
        tick(state);
      };
      due(firstRaid);
      const isRaided = at(state, 'raidSent') === state.tick;
      due(firstFlare - (radarWarning - warning));
      return [isRaided, state.flare !== null];
    };
    expect(haveDue()).toEqual([true, true]);
    bothWaves(state);
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).not.toBeNull();
    state.flare = null;
    expect(haveDue()).toEqual([false, false]);
  });

  it('is spoken of when its first wave is seen, and not for a raid of the camp', () => {
    const state = allTaken();
    const isSeen = () => {
      const [one] = raiders(state) as [Unit];
      createUnit(state, 'scoutVehicle', 'blue', one.x - 3, one.y).health = 1e9;
      run(state, 0.1);
      return at(state, 'firstWaveSeen') !== null;
    };
    sendExtra(state);
    expect(isSeen()).toBe(false);
    destroy(state.units);
    destroy(buildingsOfOutpost(state, CAMP_GUARDS));
    runUntil(state, 'firstWaveSetOut');
    run(state, 1);
    expect(isSeen()).toBe(true);
  });

  it('needs a camp centre at the end, which a mobile camp can become', () => {
    const state = allTaken();
    createUnit(state, 'mobileCamp', 'blue', 20.5, 40.5);
    destroy(buildings(state, 'blue', 'campCentre'));
    run(state, 0.1);
    expect(at(state, 'campCentreLost')).not.toBeNull();
    bothWaves(state);
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).toBeNull();
    expect(state.result).toBeUndefined();
    build(state, 'centre');
    run(state, 0.2);
    expect(at(state, 'counterAttackBeaten')).not.toBeNull();
  });

  /** Another raid of the camp's, which would otherwise come at its own time. */
  function sendExtra(state: MissionState): void {
    const story = state.story as NonNullable<MissionState['story']>;
    story.happened['campDeployed'] = state.tick - secondsToTicks(hostileTakeover.firstRaid) + 1;
    run(state, 3);
  }
});

describe('what is seen of Shinsei', () => {
  it('is their clinic, and a unit with a mutation, once each is in sight', () => {
    const state = withoutGuards();
    const [clinic] = buildings(state, 'green', 'geneClinic') as [Building];
    const { x, y } = middleOf(clinic);
    expect(at(state, 'clinicSeen')).toBeNull();
    createUnit(state, 'scoutVehicle', 'blue', x, y - 4).health = 1e9;
    const beast = createUnit(state, 'tamedBeast', 'green', x - 3, y - 4);
    beast.health = 1e9;
    run(state, 0.1);
    expect(at(state, 'clinicSeen')).not.toBeNull();
    expect(at(state, 'beastSeen')).not.toBeNull();
    expect(at(state, 'mutantSeen')).toBeNull();
    beast.living?.mutations.push('thickSkin');
    run(state, 0.1);
    expect(at(state, 'mutantSeen')).not.toBeNull();
  });

  it('is no promise that the raids end with the camp centre once they have ended', () => {
    const state = withoutGuards();
    const said = DIALOGUE.hostileTakeover.radio.find(
      ({ when }) => when === 'shinseiCentreDestroyed',
    );
    expect(said?.tooLate?.(state)).toBe(false);
    destroy(buildings(state, 'green', 'barracks'));
    tick(state);
    expect(said?.tooLate?.(state)).toBe(true);
  });
});

describe('a player who has nothing left (AC-WAR-001.1)', () => {
  /** Leaves the player without means and harvesters, and gives what they are given. */
  function given(state: MissionState) {
    destroy(unitsOf(state, 'blue', 'harvester'));
    run(state, 0.1);
    state.resources.blue = { substrate: 0, water: 0 };
    run(state, encirclement.advance + 1);
    return state.resources.blue;
  }

  it('is given a repair bot while a pump of Shinsei is left', () => {
    const state = withoutGuards('fuelPlant', 'refinery', 'factory');
    const { substrate, water } = UNITS.repairBot;
    expect(given(state)).toEqual({ substrate, water });
    // Not with one that is there.
    createUnit(state, 'repairBot', 'blue', 20.5, 28.5);
    createUnit(state, 'rifleInfantry', 'blue', 21.5, 28.5);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
  });

  it('is given a pump once only deposits without one are left, and a camp to reach them', () => {
    const state = withoutGuards('fuelPlant', 'refinery', 'factory');
    createUnit(state, 'rifleInfantry', 'blue', 21.5, 28.5);
    destroy(DEPOSITS.map((deposit) => pumpOn(state, deposit)));
    tick(state);
    const { substrate, water } = UNITS.mobileCamp;
    expect(given(state)).toEqual({ substrate, water });
    // With a second camp near the ice, only the pump is missing.
    const { x, y } = WEST.pump;
    placeBuilding(state, 'campCentre', 'blue', x - 3, y + 6, { finished: true });
    expect(given(state).substrate).toBe(COSTS.waterPump.substrate);
  });

  it('is not given a mobile camp or a repair bot that is there or paid for already', () => {
    const state = withoutGuards('fuelPlant', 'refinery', 'factory', 'barracks');
    createUnit(state, 'rifleInfantry', 'blue', 21.5, 28.5);
    const [factory] = buildings(state, 'blue', 'vehicleFactory') as [Building];
    state.resources.blue = { substrate: 1000, water: 1000 };
    tick(state, [
      { type: 'enqueue', faction: 'blue', buildingId: factory.id, unitType: 'repairBot' },
    ]);
    // Behind enough others that it isn't made while the test waits.
    factory.production?.queue.unshift(...Array<'mainTank'>(6).fill('mainTank'));
    expect(given(state)).toEqual({ substrate: 0, water: 0 });

    const camped = withoutGuards('fuelPlant', 'refinery', 'factory', 'barracks');
    createUnit(camped, 'rifleInfantry', 'blue', 21.5, 28.5);
    createUnit(camped, 'mobileCamp', 'blue', 21.5, 32.5);
    destroy(DEPOSITS.map((deposit) => pumpOn(camped, deposit)));
    tick(camped);
    expect(given(camped)).toEqual({ substrate: 0, water: 0 });
  });

  it('is given the third pump while holding two, and nothing while it is rising', () => {
    const state = withoutGuards('fuelPlant', 'refinery', 'factory');
    createUnit(state, 'rifleInfantry', 'blue', 21.5, 28.5);
    replacePump(state, MIDDLE);
    replacePump(state, EAST);
    destroy([pumpOn(state, WEST)]);
    const { x, y } = WEST.pump;
    placeBuilding(state, 'campCentre', 'blue', x - 3, y + 6, { finished: true });
    strengthen(buildings(state, 'blue'));
    expect(given(state).substrate).toBe(COSTS.waterPump.substrate);
    // So slowly that it isn't finished while the test waits.
    placeBuilding(state, 'waterPump', 'blue', x, y, { finished: false }).builtTicks = -1e6;
    expect(given(state).substrate).toBe(0);
  });

  it('is given the vehicle factory of goal 2', () => {
    const state = withoutGuards('fuelPlant', 'refinery');
    createUnit(state, 'repairBot', 'blue', 20.5, 28.5);
    createUnit(state, 'rifleInfantry', 'blue', 21.5, 28.5);
    expect(given(state).substrate).toBe(COSTS.vehicleFactory.substrate);
  });

  it('is given what it takes to fight in both of the last goals', () => {
    const state = withoutGuards('fuelPlant', 'refinery', 'factory');
    createUnit(state, 'repairBot', 'blue', 20.5, 28.5);
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build(state, 'barracks');
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);

    const attacked = allTaken('fuelPlant', 'refinery', 'barracks');
    destroy(buildings(attacked, 'blue', 'waterPump'));
    expect(given(attacked).water).toBe(UNITS.rocketInfantry.water);
  });
});

describe('Hostile takeover, played to its end (AC-WAR-001.1, AC-WAR-001.3)', () => {
  it('is won by somebody who knows it, without research, boosts or hub buildings', () => {
    const minutes = secondsToTicks(60);
    const seen = new Set<string>();
    const state = playHostileTakeover({ tanks: [1, 4, 7], ticks: 20 * minutes }, ({ events }) => {
      for (const event of events) if (event.type === 'happened') seen.add(event.name);
    });
    expect(state.result?.outcome).toBe('won');
    // Right after what is said about repair bots (AC-WAR-001.4).
    expect(at(state, 'newMeansOffered')).toBe(at(state, 'factoryBuilt'));
    expect(at(state, 'newMeansOffered')).not.toBeNull();
    const order = [...seen];
    expect(order.indexOf('newMeansOffered')).toBeGreaterThan(order.indexOf('factoryBuilt'));
    // A script needs a good part less than a player, as in The hot edge.
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(9);
    expect(length).toBeLessThan(14);
    for (const name of ['firstPackSeen', 'beastSeen', 'healingSeen', 'firstRaidSetOut']) {
      expect(seen, name).toContain(name);
    }
  }, 20_000);

  it('is lost by somebody who only waits', () => {
    const state = withCamp('fuelPlant', 'factory');
    buildings(state, 'blue').forEach((one) => (one.health = COSTS[one.type].health));
    run(state, 12 * 60);
    expect(state.result?.outcome).toBe('lost');
  }, 20_000);
});
