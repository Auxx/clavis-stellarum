import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { flareStatus } from '../economy/flares';
import { drainedPercent } from '../economy/fuel-deposit';
import { CAMP_MARK, DEPOSIT_MIDDLE } from '../map/big-strike-map';
import { createMission, type MissionState, tick } from '../mission';
import { BIG_STRIKE } from '../scenarios/big-strike';
import { canMakeInWar } from '../scenarios/encirclement';
import { SCENARIOS } from '../scenarios/scenario';
import { playBigStrike } from '../testing/big-strike-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { isOnFreeTile } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';

const { bigStrike, encirclement, fuelDeposit, units: UNITS, buildings: COSTS } = VALUES;
const { attacks, packs, lastAttack, lastAttackDelay } = bigStrike;

const start = () => createMission({ scenario: BIG_STRIKE, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const own = (state: MissionState, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === 'blue' && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const unitsOf = (state: MissionState, ids: readonly number[]) =>
  state.units.filter(({ id }) => ids.includes(id));
/** The units of one attack, or of all, that are on the map. */
const raiders = (state: MissionState, number?: number) =>
  unitsOf(
    state,
    state.raids.active.flatMap((one) =>
      number === undefined || one.number === number ? one.unitIds : [],
    ),
  );
const LAST = attacks.length + 1;

/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) expect(countOf(units, type), type).toBe(count);
}

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  centre: ['campCentre', 21, 32],
  fuelPlant: ['fuelPlant', 18, 30],
  refinery: ['substrateRefinery', 17, 26],
  barracks: ['barracks', 24, 38],
  factory: ['vehicleFactory', 26, 30],
  rig0: ['fuelRig', 46, 29],
  rig1: ['fuelRig', 49, 31],
  rig2: ['fuelRig', 47, 34],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;
const RIGS = ['rig0', 'rig1', 'rig2'] as const;

/** Adds finished buildings that nobody destroys. */
const build = (state: MissionState, ...places: Place[]) =>
  places.map((place) => {
    const [type, x, y] = PLACES[place];
    const building = placeBuilding(state, type, 'blue', x, y, { finished: true });
    building.health = 1e9;
    return building;
  });

/** A camp and some fuel rigs, without animals and units, unless told to keep them. */
function withCamp(rigs = 0, ...places: Place[]): MissionState {
  const state = start();
  tick(state);
  state.units = [];
  state.packs = [];
  build(state, 'centre', ...RIGS.slice(0, rigs), ...places);
  tick(state);
  return state;
}

/** Leaves so much of the deposit that a percentage is drained in the next moment. */
function drainTo(state: MissionState, percent: number): void {
  state.map.fuelLeft = fuelDeposit.fuel * (1 - percent / 100);
}
/** Runs until some percent of the deposit is drained, by the fuel rigs that stand there. */
function drainUntil(state: MissionState, percent: number): void {
  for (let left = secondsToTicks(1300); left > 0 && drainedPercent(state.map) < percent; left--) {
    tick(state);
  }
  expect(drainedPercent(state.map)).toBe(percent);
}

describe('the start of The big strike (AC-WAR-007.1, AC-WAR-007.3)', () => {
  it('can be opened by its name, and has the units and what can be made', () => {
    expect(SCENARIOS['bigStrike']).toBe(BIG_STRIKE);
    const state = start();
    const types = (faction: string) =>
      state.units
        .filter((unit) => unit.faction === faction)
        .map(({ type }) => type)
        .sort();
    expect(types('blue')).toEqual([
      'mainTank',
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
    ]);
    expect(types('wildlife')).toEqual([
      ...Array<string>(bigStrike.restingPack.size).fill('nipper'),
      'slab',
      'slab',
    ]);
    expect(types('green')).toEqual([]);
    expect(state.missionNumber).toBe(8);
    const usual = canMakeInWar(8);
    expect(state.canMake).toEqual({ ...usual, buildings: [...usual.buildings, 'fuelRig'] });
    expect(state.resources.blue).toEqual(bigStrike.start);
    expect(state.map.fuelLeft).toBe(fuelDeposit.fuel);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.bigStrike;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it('has a pack at the deposit that stays until somebody comes near', () => {
    const state = start();
    const nippers = state.units.filter(({ type }) => type === 'nipper');
    const before = nippers.map(({ x, y }) => ({ x, y }));
    run(state, 60);
    expect(nippers.map(({ x, y }) => ({ x, y }))).toEqual(before);
    const [first] = nippers as [Unit];
    const tank = createUnit(state, 'mainTank', 'blue', first.x - 5, first.y);
    run(state, 3);
    expect(tank.health).toBeLessThan(UNITS.mainTank.health);
  });

  it('moves a calm slab out of the way of a fuel rig', () => {
    const state = start();
    build(state, 'centre', 'fuelPlant');
    state.resources.blue.substrate = 5000;
    state.vision.blue.revealed.fill(true);
    const slabs = state.units.filter(({ type }) => type === 'slab');
    for (const rig of RIGS) {
      const [buildingType, x, y] = PLACES[rig];
      tick(state, [{ type: 'construct', faction: 'blue', buildingType, x, y }]);
      run(state, COSTS.fuelRig.buildTime + 1);
    }
    expect(own(state, 'fuelRig').map(({ finished }) => finished)).toEqual([true, true, true]);
    expect(slabs.map((slab) => isOnFreeTile(state, slab))).toEqual([true, true]);
    expect(slabs.map(({ health }) => health)).toEqual(slabs.map(() => UNITS.slab.health));
  });

  it('has flares that hurt units in the open', () => {
    const state = withCamp();
    run(state, bigStrike.firstFlare - 1);
    expect(flareStatus(state).phase).toBe('none');
    const squad = createUnit(state, 'rifleInfantry', 'blue', 24.5, 36.5);
    run(state, VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    expect(at(state, 'firstFlareAnnounced')).not.toBeNull();
    expect(squad.health).toBeLessThan(UNITS.rifleInfantry.health);
  });
});

describe('the goals (AC-WAR-007.1, AC-WAR-007.4)', () => {
  it('lead from the camp to a fuel rig, and then show how much is drained', () => {
    const state = start();
    tick(state);
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    build(state, 'centre');
    tick(state);
    expect(current(state)).toEqual(['rigBuilt']);
    expect(goal(state, 'rigBuilt')?.place).toEqual(DEPOSIT_MIDDLE);
    state.units = [];
    build(state, 'rig0');
    tick(state);
    expect(current(state)).toEqual(['depositDrained']);
    expect(goal(state, 'depositDrained')?.percent).toBe(0);
    drainTo(state, 47);
    tick(state);
    expect(goal(state, 'depositDrained')?.percent).toBe(47);
  });

  it('keep what is drained when the fuel rig is lost, which is told', () => {
    const state = withCamp(1);
    drainTo(state, 5);
    destroy(own(state, 'fuelRig'));
    run(state, 5);
    expect(at(state, 'rigLost')).not.toBeNull();
    expect(goal(state, 'depositDrained')?.percent).toBe(5);
    expect(current(state)).toEqual(['depositDrained']);
  });
});

describe('the attacks (AC-WAR-007.5, AC-WAR-007.7)', () => {
  const FROM = [['east'], ['south'], ['east', 'south'], ['east']];
  const NAMES = ['firstAttack', 'secondAttack', 'thirdAttack', 'fourthAttack'];
  const isFrom: Record<string, (unit: Unit) => boolean> = {
    east: ({ x }) => x > 85,
    south: ({ y }) => y > 55,
  };

  it.each([1, 3])('set out when so much is drained, by %d fuel rigs', (rigs) => {
    const state = withCamp(rigs);
    attacks.forEach(({ percent, units }, index) => {
      const name = `${NAMES[index] as string}SetOut`;
      // The last seconds before each share, because all of it takes one fuel rig 20 minutes.
      drainTo(state, percent - 1);
      drainUntil(state, percent - 1);
      expect(at(state, name)).toBeNull();
      expect(raiders(state)).toEqual([]);
      const before = state.tick;
      drainUntil(state, percent);
      expect(at(state, name)).toBe(state.tick);
      // 1% is 12 seconds of one fuel rig.
      expect(state.tick - before).toBeCloseTo(secondsToTicks(12 / rigs), -1);
      runTicks(state, 30);
      const came = raiders(state, index + 1);
      expectForce(came, units);
      for (const edge of FROM[index] ?? []) expect(came.some(isFrom[edge] as never)).toBe(true);
      expect(came.every((unit) => FROM[index]?.some((edge) => isFrom[edge]?.(unit)))).toBe(true);
      destroy([...came, ...state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds))]);
      tick(state);
    });
  });

  it('come while an earlier one still goes on', () => {
    const state = withCamp(3);
    drainTo(state, 10);
    run(state, 2);
    const [first] = raiders(state, 1) as [Unit];
    expect(first).toBeDefined();
    drainTo(state, 30);
    run(state, 2);
    expect(raiders(state, 1).length).toBeGreaterThan(0);
    expectForce(raiders(state, 2), attacks[1]?.units ?? {});
  });

  it('come both when two shares are reached at once', () => {
    const state = withCamp(1);
    drainTo(state, 50);
    run(state, 2);
    expect([1, 2, 3, 4].map((number) => raiders(state, number).length > 0)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('do not come while nobody drains, however long that is', () => {
    const state = withCamp(1);
    drainTo(state, 25);
    run(state, 1);
    destroy([...raiders(state), ...own(state, 'fuelRig')]);
    destroy(state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds)));
    run(state, 300);
    expect(drainedPercent(state.map)).toBe(25);
    expect(raiders(state)).toEqual([]);
    expect(at(state, 'secondAttackSetOut')).toBeNull();
    build(state, 'rig1');
    drainUntil(state, 30);
    expect(at(state, 'secondAttackSetOut')).not.toBeNull();
  });
});

describe('the packs for the fuel rigs (AC-WAR-007.5)', () => {
  it.each([1, 3])('come out of the nests when so much is drained, by %d fuel rigs', (rigs) => {
    const state = withCamp(rigs);
    for (const { percent, sizes } of packs) {
      drainTo(state, percent - 1);
      run(state, 0.1);
      destroy([...raiders(state), ...state.packs.flatMap((one) => unitsOf(state, one.unitIds))]);
      tick(state);
      expect(state.packs).toEqual([]);
      drainUntil(state, percent);
      expect(state.packs.map(({ unitIds }) => unitIds.length)).toEqual(sizes);
    }
  });

  it.each([
    [0, 'firstRigPackSeen'],
    [1, 'secondRigPackSeen'],
    [3, 'lastRigPacksSeen'],
  ] as const)('are named by which they are when they are seen: %i', (index, name) => {
    const state = withCamp(1);
    drainTo(state, packs[index]?.percent ?? 0);
    tick(state);
    expect(at(state, name)).toBeNull();
    const [nipper] = unitsOf(state, state.packs.at(-1)?.unitIds ?? []) as [Unit];
    createUnit(state, 'scoutVehicle', 'blue', nipper.x - 4, nipper.y);
    run(state, 0.2);
    expect(at(state, name)).not.toBeNull();
  });
});

describe('what they go for (AC-WAR-007.5)', () => {
  /** Lets the first attack and the first pack come. */
  function attacked(rigs: number, ...places: Place[]): MissionState {
    const state = withCamp(rigs, ...places);
    drainTo(state, 20);
    run(state, 2);
    return state;
  }
  const targets = (state: MissionState) => [
    ...state.raids.active.map(({ targetId }) => targetId),
    ...state.packs.map(({ targetId }) => targetId),
  ];

  it('is a fuel rig, past everything else', () => {
    const state = attacked(2, 'factory');
    const rigs = own(state, 'fuelRig').map(({ id }) => id);
    for (const id of targets(state)) expect(rigs).toContain(id);
    expect(targets(state)).toHaveLength(2);
  });

  it('is the nearest building when no fuel rig is left', () => {
    const state = attacked(1, 'factory');
    destroy(own(state, 'fuelRig'));
    run(state, 1);
    const [factory] = own(state, 'vehicleFactory') as [Building];
    expect(targets(state)).toEqual([factory.id, factory.id]);
  });

  it('is the next fuel rig when one is lost', () => {
    const state = attacked(2);
    const [one, other] = own(state, 'fuelRig') as [Building, Building];
    destroy([one]);
    run(state, 1);
    expect(targets(state)).toEqual([other.id, other.id]);
  });

  it('is each other where they meet, and what is left goes on', () => {
    const state = attacked(1);
    const [rig] = own(state, 'fuelRig') as [Building];
    const green = raiders(state);
    const nippers = state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds));
    // The pack gets in the way of the attack, and the player sees it.
    nippers.forEach((nipper, i) => Object.assign(nipper, { x: 66 + i * 0.7, y: 31.5 }));
    green.forEach((unit, i) => Object.assign(unit, { x: 72 + i * 0.9, y: 26.5 }));
    createUnit(state, 'scoutVehicle', 'blue', 62.5, 31.5).health = 1e9;
    let last = 0;
    for (let left = secondsToTicks(60); left > 0; left--) {
      tick(state);
      const sides = [raiders(state).length, state.packs.length];
      if (last === 0 && sides.some((count) => count === 0)) last = state.tick;
    }
    expect(at(state, 'wildlifeFought')).not.toBeNull();
    // One side is gone, and the other is at the fuel rig.
    expect(last).toBeGreaterThan(0);
    const left = [
      ...raiders(state),
      ...state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds)),
    ];
    expect(left.length).toBeGreaterThan(0);
    expect(rig.health).toBeLessThan(1e9);
  });
});

describe('the last attack (AC-WAR-007.6, AC-WAR-007.8, AC-WAR-007.9)', () => {
  /** Runs to a moment after the deposit is empty, and leaves nobody from before. */
  function emptied(rigs: number, ...places: Place[]): MissionState {
    const state = withCamp(rigs, ...places);
    drainTo(state, 99);
    tick(state);
    drainUntil(state, 100);
    return state;
  }
  const clear = (state: MissionState) =>
    destroy([...raiders(state), ...state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds))]);

  it.each([1, 3])('comes from both sides 30 seconds after %d fuel rigs emptied it', (rigs) => {
    const state = emptied(rigs);
    clear(state);
    expect(at(state, 'depositDrained')).not.toBeNull();
    expect(current(state)).toEqual(['lastAttackBeaten']);
    const since = at(state, 'depositDrained') as number;
    runTicks(state, since + secondsToTicks(lastAttackDelay) - state.tick - 1);
    expect(raiders(state)).toEqual([]);
    runTicks(state, 30);
    expectForce(raiders(state, LAST), lastAttack);
    expect(raiders(state).some(({ x }) => x > 85)).toBe(true);
    expect(raiders(state).some(({ y }) => y > 55)).toBe(true);
    const [chimera] = raiders(state).filter(({ type }) => type === 'chimera') as [Unit];
    expect(chimera.living?.mutations).toEqual(VALUES.chimeraMutations);
    // For the camp, not for the fuel rigs.
    const rigIds = own(state, 'fuelRig').map(({ id }) => id);
    for (const { targetId } of state.raids.active) expect(rigIds).not.toContain(targetId);
  });

  it('comes also when no fuel rig is left', () => {
    const state = emptied(1);
    destroy(own(state, 'fuelRig'));
    run(state, lastAttackDelay + 2);
    expectForce(raiders(state, LAST), lastAttack);
    // Not told any more, because the fuel is out.
    expect(at(state, 'rigLost')).toBeNull();
  });

  it('is all that has to be beaten, whoever is left of earlier attacks and packs', () => {
    const state = emptied(3);
    // Or they and Shinsei would be the end of each other by then.
    run(state, 1);
    for (const { unitIds } of state.packs) {
      for (const nipper of unitsOf(state, unitIds)) nipper.health = 1e9;
    }
    for (const unit of raiders(state)) unit.health = 1e9;
    run(state, lastAttackDelay + 1);
    const last = raiders(state, LAST);
    expectForce(last, lastAttack);
    destroy(last.slice(1));
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
    destroy(last);
    run(state, 0.2);
    expect(raiders(state).length).toBeGreaterThan(0);
    expect(state.packs.length).toBeGreaterThan(0);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
    // Nothing loses it any more.
    destroy(state.buildings);
    run(state, VALUES.story.lastWords);
    expect(at(state, 'missionLost')).toBeNull();
    expect(state.result?.outcome).toBe('won');
  });

  it('is not beaten before it has come', () => {
    const state = emptied(1);
    clear(state);
    run(state, lastAttackDelay - 2);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
  });

  it('is followed by no more packs and flares', () => {
    const state = emptied(1);
    run(state, lastAttackDelay + 2);
    destroy(raiders(state));
    clear(state);
    tick(state);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
    run(state, bigStrike.flareInterval + 5);
    expect(state.packs).toEqual([]);
    expect(at(state, 'flareCalled')).toBeNull();
  });

  it('can be beaten with only a mobile camp', () => {
    const state = emptied(1);
    clear(state);
    createUnit(state, 'mobileCamp', 'blue', 9.5, 33.5);
    destroy(own(state));
    run(state, 0.1);
    expect(at(state, 'campCentreLost')).not.toBeNull();
    run(state, lastAttackDelay + 2);
    expectForce(raiders(state, LAST), lastAttack);
    destroy(raiders(state));
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
  });
});

describe('the last attack without anything to go for (AC-WAR-007.9)', () => {
  it('comes while the only camp centre is still rising, and then goes for that', () => {
    const state = withCamp(1);
    drainTo(state, 100);
    tick(state);
    destroy([...raiders(state), ...state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds))]);
    const mobile = createUnit(state, 'mobileCamp', 'blue', 9.5, 33.5);
    destroy(own(state));
    run(state, lastAttackDelay - 1);
    destroy([
      mobile,
      ...raiders(state),
      ...state.packs.flatMap(({ unitIds }) => unitsOf(state, unitIds)),
    ]);
    const camp = placeBuilding(state, 'campCentre', 'blue', 21, 32, { finished: false });
    run(state, 3);
    expect(camp.finished).toBe(false);
    expectForce(raiders(state, LAST), lastAttack);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
    run(state, COSTS.campCentre.buildTime);
    expect(camp.finished).toBe(true);
    expect(state.raids.active.map(({ targetId }) => targetId)).toEqual([camp.id, camp.id]);
  });
});

describe('a player who has nothing left (AC-WAR-005.1)', () => {
  /** Leaves the player without means and harvesters, and gives what they are given. */
  function given(state: MissionState) {
    destroy(state.units.filter(({ type }) => type === 'harvester'));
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

  it('is given a fuel rig while somebody can fight', () => {
    const state = withCamp();
    createUnit(state, 'mainTank', 'blue', 24.5, 36.5);
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build(state, 'fuelPlant');
    expect(given(state).substrate).toBe(COSTS.fuelRig.substrate);
    // Also when the one there was is lost.
    const [rig] = build(state, 'rig0') as [Building];
    tick(state);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
    destroy([rig]);
    expect(given(state).substrate).toBe(COSTS.fuelRig.substrate);
  });

  it('is given somebody who can fight first, also for the last attack', () => {
    const state = withCamp(1);
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build(state, 'fuelPlant', 'refinery');
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build(state, 'barracks');
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);
    drainTo(state, 100);
    tick(state);
    expect(current(state)).toEqual(['lastAttackBeaten']);
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);
  });
});

describe('The big strike, played to its end (AC-WAR-005.1)', () => {
  // Draining takes 20 minutes with one fuel rig, and 6 minutes 40 seconds with three.
  it.each([
    [1, 22, 27],
    [3, 10, 14],
  ] as const)(
    'is won by somebody who knows it, with %d fuel rigs at once',
    (rigs, least, most) => {
      const minutes = secondsToTicks(60);
      const seen = new Set<string>();
      const state = playBigStrike({ rigs, ticks: 35 * minutes }, ({ events }) => {
        for (const event of events) if (event.type === 'happened') seen.add(event.name);
      });
      expect(state.result?.outcome).toBe('won');
      const length = (state.result?.ticks ?? 0) / minutes;
      expect(length).toBeGreaterThan(least);
      expect(length).toBeLessThan(most);
      for (const name of [
        'firstRigPackSeen',
        'secondRigPackSeen',
        'lastRigPacksSeen',
        'fourthAttackSetOut',
        'chimeraSeen',
      ]) {
        expect(seen, name).toContain(name);
      }
    },
    30_000,
  );

  it('is lost by somebody who builds a fuel rig and then only waits', () => {
    const state = withCamp(1, 'fuelPlant', 'factory');
    own(state).forEach((one) => (one.health = COSTS[one.type].health));
    run(state, 25 * 60);
    expect(drainedPercent(state.map)).toBeLessThan(100);
    expect(at(state, 'depositDrained')).toBeNull();
    expect(state.result?.outcome).toBe('lost');
  }, 30_000);
});
