import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { radarWorks } from '../buildings/radar';
import { secondsToTicks } from '../clock';
import { flareStatus, isFlareOn } from '../economy/flares';
import { factionFuel, turretsActive } from '../economy/fuel';
import { buildingsOfOutpost } from '../enemy/guards';
import { distance } from '../map/map-checks';
import { CAMP_MARK, CITY_PLACES, WAITING_PLACES } from '../map/shock-treatment-map';
import { createMission, type MissionState, tick } from '../mission';
import { canMakeInWar } from '../scenarios/encirclement';
import { SCENARIOS } from '../scenarios/scenario';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { CITY_GUARDS, OFFICE_GUARDS, WAY_GUARDS } from './shock-treatment';

const { shockTreatment, greatFlares, encirclement, headOffice, buildings: COSTS } = VALUES;
const { firstFlare, flareInterval, earlyRaid, flareRaid, beastsAfter } = shockTreatment;
/** From when the camp centre stands to the announcement of the first great flare. */
const FIRST_TOLD = firstFlare - greatFlares.warning;

const start = () => createMission({ scenario: SHOCK_TREATMENT, seed: 1 });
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
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) {
    expect(countOf(units, type), type).toBe(count);
  }
}

/** Where the tests put a camp centre: at the mark, and half-way to the city. */
const HOME = { x: 43, y: 13 };
const HALF_WAY = { x: 55, y: 45 };
const addCentre = (state: MissionState, { x, y }: { x: number; y: number }) => {
  const centre = placeBuilding(state, 'campCentre', 'blue', x, y, { finished: true });
  centre.health = 1e9;
  return centre;
};

/** The player has only a camp centre, and Shinsei nobody and no turrets. The mission has just begun to count. */
function withCamp(): MissionState {
  const state = start();
  state.units = [];
  destroy(buildings(state, 'green', 'gunTurret'));
  addCentre(state, HOME);
  tick(state);
  expect(at(state, 'campDeployed')).toBe(state.tick);
  return state;
}

/** Runs to a number of seconds after the camp centre was finished, and some ticks. */
function runTo(state: MissionState, seconds: number, ticksMore = 0): void {
  const since = at(state, 'campDeployed') ?? 0;
  runTicks(state, since + secondsToTicks(seconds) + ticksMore - state.tick);
}

const fell = (state: MissionState) => {
  destroy(buildings(state, 'green', 'headOffice'));
  tick(state);
};

describe('the start of Shock treatment (REQ-WAR-012)', () => {
  it('can be opened by its name, and has the units and what can be made (AC-WAR-011.2)', () => {
    expect(SCENARIOS['shockTreatment']).toBe(SHOCK_TREATMENT);
    const state = start();
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mainTank',
      'mainTank',
      'mobileCamp',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    expect(state.resources.blue).toEqual(shockTreatment.start);
    const { canMake } = createMission({ scenario: SHOCK_TREATMENT, seed: 1, missionNumber: 9 });
    expect(canMake).toEqual(canMakeInWar(7));
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.shockTreatment;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it.each([
    [WAY_GUARDS.west, [3, 1, 2, 2, 0], 4],
    [WAY_GUARDS.east, [3, 1, 2, 2, 0], 4],
    [OFFICE_GUARDS, [4, 2, 3, 2, 1], 4],
  ])('has the guards in values.md, %s', (group, counts, turrets) => {
    const state = start();
    const guards = state.units.filter(({ guardPost }) => guardPost?.group === group);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank', 'chimera'];
    expect(types.map((type) => countOf(guards, type))).toEqual(counts);
    expect(guards).toHaveLength(counts.reduce((sum, count) => sum + count, 0));
    const guns = buildingsOfOutpost(state, group).filter(({ type }) => type === 'gunTurret');
    expect(guns).toHaveLength(turrets);
  });

  it('has all of the city, and every building defended by some guards (AC-WAR-011.3, D-23.5)', () => {
    const state = start();
    const count = (type: BuildingType) => buildings(state, 'green', type).length;
    expect(count('fuelPlant')).toBe(4);
    for (const type of [
      'headOffice',
      'barracks',
      'vehicleFactory',
      'geneClinic',
      'radar',
    ] as const) {
      expect(count(type), type).toBe(1);
    }
    expect(count('campCentre')).toBe(0);
    const defended = CITY_GUARDS.flatMap((group) => buildingsOfOutpost(state, group));
    expect(defended).toHaveLength(buildings(state, 'green').length);
  });

  it('has the chimera with its mutations', () => {
    const state = start();
    tick(state);
    const chimera = state.units.find(({ type }) => type === 'chimera');
    expect(chimera?.living?.mutations).toEqual(VALUES.chimeraMutations);
  });

  it('has just enough fuel, so that the radar stops with the first plant that is lost', () => {
    const state = start();
    tick(state);
    expect(radarWorks(state, 'green')).toBe(true);
    destroy(buildings(state, 'green', 'fuelPlant').slice(0, 1));
    run(state, 0.1);
    expect(radarWorks(state, 'green')).toBe(false);
  });

  it('leaves the player alone who only waits in the shade near the city', () => {
    const state = start();
    const { x, y } = WAITING_PLACES.west;
    const squad = createUnit(state, 'rifleInfantry', 'blue', x + 0.5, y + 0.5);
    run(state, 60);
    expect(squad.health).toBe(VALUES.units.rifleInfantry.health);
  });
});

describe('the goals of Shock treatment (AC-WAR-012.1, 012.2)', () => {
  it('ask for the camp, the time until the great flare, the head office and its ruins', () => {
    const state = start();
    tick(state);
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    state.units = state.units.filter(({ faction }) => faction === 'blue');
    addCentre(state, HALF_WAY);
    tick(state);
    expect(current(state)).toEqual(['flareAwaited']);
    const countdown = goal(state, 'flareAwaited');
    expect(countdown?.ticksLeft).toBe(secondsToTicks(firstFlare));
    expect(countdown?.canEnd).toBeUndefined();
    expect([countdown?.place, ...(countdown?.otherPlaces ?? [])]).toEqual(
      [WAITING_PLACES.west, WAITING_PLACES.east].map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 })),
    );
    // Nor by a command for it.
    tick(state, [{ type: 'endCountdown', goal: 'flareAwaited' }]);
    expect(current(state)).toEqual(['flareAwaited']);
  });

  it('has the countdown end in the tick in which the first great flare starts', () => {
    const state = withCamp();
    runTo(state, firstFlare, -1);
    expect(isFlareOn(state)).toBe(false);
    expect(at(state, 'flareAwaited')).toBeNull();
    while (!isFlareOn(state)) tick(state);
    expect(state.flare?.strength).toBe('great');
    expect(Math.abs((at(state, 'flareAwaited') ?? 0) - state.tick)).toBeLessThanOrEqual(1);
    runTo(state, firstFlare, 2);
    expect(current(state)).toEqual(['headOfficeDestroyed']);
    const [office] = buildings(state, 'green', 'headOffice');
    expect(goal(state, 'headOfficeDestroyed')?.place).toEqual(middleOf(office as Building));
  });

  it('are all done with the head office before the first great flare, which never comes', () => {
    const state = withCamp();
    run(state, 30);
    const tank = createUnit(state, 'mainTank', 'blue', 36.5, 100.5);
    fell(state);
    expect(current(state)).toEqual(['ruinsSearched']);
    expect(at(state, 'flareAwaited')).toBe(state.tick);
    runTo(state, firstFlare + 30);
    expect(flareStatus(state).phase).not.toBe('under way');
    expect(at(state, 'firstFlareAnnounced')).toBeNull();
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    const { x, y } = CITY_PLACES.headOffice;
    Object.assign(tank, { x: x + 2, y: y + 5 });
    tick(state);
    expect(at(state, 'ruinsSearched')).toBe(state.tick);
    run(state, headOffice.lastWords - 1);
    expect(state.result).toBeUndefined();
    run(state, 1);
    expect(state.result?.outcome).toBe('won');
  });

  it('are done with the head office even before there is a camp', () => {
    const state = start();
    tick(state);
    fell(state);
    expect(current(state)).toEqual(['ruinsSearched']);
    run(state, firstFlare / 4);
    expect(state.result).toBeUndefined();
    expect(state.flare).toBeNull();
  });
});

describe('the great flares (AC-WAR-012.4)', () => {
  it('come again and again, announced a minute ahead, and stop the turrets of both', () => {
    const state = withCamp();
    for (const [type, x, y] of [
      ['fuelPlant', 47, 12],
      ['gunTurret', 44, 20],
    ] as const) {
      // A raid comes with each.
      placeBuilding(state, type, 'blue', x, y, { finished: true }).health = 1e9;
    }
    for (let turn = 0; turn < 3; turn++) {
      const starts = firstFlare + turn * flareInterval;
      runTo(state, starts - greatFlares.warning, -1);
      expect(flareStatus(state).phase).not.toBe('coming');
      for (const side of ['blue', 'green'] as const) {
        expect(turretsActive(factionFuel(state, side)), side).toBe(true);
      }
      runTo(state, starts - greatFlares.warning, 2);
      expect(flareStatus(state)).toMatchObject({ phase: 'coming', strength: 'great' });
      runTo(state, starts, 2);
      expect(isFlareOn(state)).toBe(true);
      for (const side of ['blue', 'green'] as const) {
        expect(turretsActive(factionFuel(state, side)), side).toBe(false);
      }
      expect(radarWorks(state, 'green')).toBe(false);
      runTo(state, starts + greatFlares.length, 2);
      expect(flareStatus(state)).toMatchObject({ phase: 'later', strength: 'great' });
    }
  });

  it('are spoken of at the first and at the second', () => {
    const state = withCamp();
    const told = [
      'firstFlareAnnounced',
      'firstFlareStarted',
      'firstFlareEnded',
      'secondFlareAnnounced',
    ];
    runTo(state, firstFlare + flareInterval);
    const ticks = told.map((name) => at(state, name) ?? 0);
    const since = at(state, 'campDeployed') ?? 0;
    const planned = [
      FIRST_TOLD,
      firstFlare,
      firstFlare + greatFlares.length,
      FIRST_TOLD + flareInterval,
    ];
    ticks.forEach((when, i) => {
      const expected = since + secondsToTicks(planned[i] as number);
      expect(Math.abs(when - expected), told[i]).toBeLessThanOrEqual(1);
    });
  });
});

describe('the raids from the city (AC-WAR-012.5)', () => {
  /** Where the nearest of the raiders is, from the camp centre that was given. */
  const nearest = (state: MissionState, centre: Building) =>
    Math.min(Infinity, ...raiders(state).map((one) => distance(one, middleOf(centre))));

  it('are a small one before the first great flare, and then one with each', () => {
    const state = withCamp();
    runTo(state, earlyRaid.time, -1);
    expect(state.raids.active).toEqual([]);
    runTo(state, earlyRaid.time + 4);
    const small = raiders(state);
    expectForce(small, earlyRaid.units);
    expect(small.every(({ y }) => y > 85)).toBe(true);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
    destroy(small);
    for (const turn of [0, 1, 2]) {
      runTo(state, FIRST_TOLD + turn * flareInterval, -1);
      expect(state.raids.active, `raid ${turn}`).toEqual([]);
      runTo(state, FIRST_TOLD + turn * flareInterval + 5);
      expectForce(raiders(state), { ...flareRaid, tamedBeast: 0 });
      runTo(state, FIRST_TOLD + turn * flareInterval + beastsAfter + 5);
      const large = raiders(state);
      expectForce(large, flareRaid);
      destroy(large);
    }
    expect(at(state, 'firstFlareRaidSetOut')).not.toBeNull();
  });

  it.each(['augmentedTrooper', 'tamedBeast'] as const)(
    'get to the camp about when the first great flare begins: %s',
    (type) => {
      const state = withCamp();
      const [centre] = buildings(state, 'blue', 'campCentre') as [Building];
      runTo(state, FIRST_TOLD, -1);
      destroy(raiders(state));
      let reached: number | null = null;
      while (reached === null && state.tick < secondsToTicks(firstFlare + 60)) {
        tick(state);
        const isThere = raiders(state).some(
          (one) => one.type === type && distance(one, middleOf(centre)) < 8,
        );
        if (isThere) reached = state.tick;
      }
      const begins = (at(state, 'campDeployed') ?? 0) + secondsToTicks(firstFlare);
      expect(Math.abs((reached ?? Infinity) - begins)).toBeLessThan(secondsToTicks(10));
    },
  );

  it('head for a camp that has moved', () => {
    const state = withCamp();
    destroy(buildings(state, 'blue'));
    const moved = addCentre(state, HALF_WAY);
    runTo(state, FIRST_TOLD, -1);
    destroy(raiders(state));
    runTo(state, firstFlare + 10);
    expect(nearest(state, moved)).toBeLessThan(6);
  });

  it('do not set out, and are not spoken of, while the player has only a mobile camp', () => {
    const state = withCamp();
    createUnit(state, 'mobileCamp', 'blue', 44.5, 9.5);
    destroy(buildings(state, 'blue'));
    runTo(state, firstFlare);
    expect(state.raids.made).toBe(0);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    expect(at(state, 'firstFlareRaidSetOut')).toBeNull();
    // The small one doesn't come late either.
    addCentre(state, HOME);
    run(state, 30);
    expect(state.raids.made).toBe(0);
  });

  it('end with the barracks', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    runTo(state, firstFlare + flareInterval);
    expect(state.raids.made).toBe(0);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    expect(at(state, 'firstFlareRaidSetOut')).toBeNull();
    expect(at(state, 'secondFlareAnnounced')).not.toBeNull();
  });

  it('have no beasts when the barracks is lost after the others have left', () => {
    const state = withCamp();
    runTo(state, FIRST_TOLD, 1);
    const made = state.raids.made;
    expect(raiders(state).some(({ type }) => type === 'augmentedTrooper')).toBe(true);
    const beasts = () => raiders(state).filter(({ type }) => type === 'tamedBeast').length;
    const before = beasts();
    destroy(buildings(state, 'green', 'barracks'));
    run(state, beastsAfter + 5);
    expect(state.raids.made).toBe(made);
    expect(beasts()).toBeLessThanOrEqual(before);
  });

  it('never give Shinsei more units than they may have (AC-WAR-011.12)', () => {
    const state = start();
    state.units = state.units.filter(({ faction }) => faction === 'green');
    for (const guard of state.units) guard.health = 1e9;
    addCentre(state, HOME);
    let most = 0;
    for (let i = 0; i < secondsToTicks(firstFlare + 2 * flareInterval); i++) {
      tick(state);
      for (const raider of raiders(state)) raider.health = 1e9;
      most = Math.max(most, state.units.filter(({ faction }) => faction === 'green').length);
    }
    expect(most).toBeLessThanOrEqual(headOffice.mostUnits);
    // Even with everybody of the small one left, the first large one comes.
    expect(at(state, 'firstFlareRaidSetOut')).not.toBeNull();
  });
});

describe('the end of the city (AC-WAR-011.6 to 011.8)', () => {
  it('stops a raid that is in the camp of the player, and is still won', () => {
    const state = withCamp();
    const [centre] = buildings(state, 'blue', 'campCentre') as [Building];
    const tank = createUnit(state, 'mainTank', 'blue', 36.5, 100.5);
    runTo(state, firstFlare + 20);
    const raid = raiders(state);
    expect(raid.length).toBeGreaterThan(0);
    expect(centre.health).toBeLessThan(1e9);
    fell(state);
    run(state, 1);
    const { health } = centre;
    const places = raid.map(({ x, y }) => [x, y]);
    run(state, 10);
    expect(centre.health).toBe(health);
    expect(raid.map(({ x, y }) => [x, y])).toEqual(places);
    // Not even without the camp.
    destroy([centre]);
    run(state, 1);
    expect(state.result).toBeUndefined();
    expect(at(state, 'missionLost')).toBeNull();
    expect(at(state, 'campCentreLost')).toBeNull();
    const { x, y } = CITY_PLACES.headOffice;
    Object.assign(tank, { x: x + 2, y: y + 5 });
    tick(state);
    expect(at(state, 'ruinsSearched')).toBe(state.tick);
    tick(state, [{ type: 'storyHeard' }]);
    expect(state.result?.outcome).toBe('won');
  });
});

describe('a player who has nothing left (AC-WAR-011.1)', () => {
  /** Leaves the player without means, and gives what they are given. */
  function given(state: MissionState) {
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
    createUnit(state, 'mobileCamp', 'blue', 44.5, 9.5);
    destroy(buildings(state, 'blue', 'campCentre'));
    run(state, 0.1);
    expect(at(state, 'campCentreLost')).not.toBeNull();
    expect(state.result).toBeUndefined();
  });

  it('is given what it takes to have somebody who can fight', () => {
    const state = withCamp();
    const build = (type: BuildingType, x: number, y: number) =>
      placeBuilding(state, type, 'blue', x, y, { finished: true });
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build('fuelPlant', 47, 12);
    build('substrateRefinery', 39, 11);
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build('barracks', 40, 16);
    expect(given(state).water).toBe(VALUES.units.rocketInfantry.water);
    createUnit(state, 'rifleInfantry', 'blue', 42.5, 20.5);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
  });
});
