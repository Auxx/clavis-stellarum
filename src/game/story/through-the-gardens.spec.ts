import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { factionFuel, turretsActive } from '../economy/fuel';
import { bringFlareForward, flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { distance } from '../map/map-checks';
import {
  CAMP_MARK,
  CITY_PLACES,
  GARDEN_PLACES,
  type GardenPlace,
} from '../map/through-the-gardens-map';
import { createMission, type MissionState, tick } from '../mission';
import { canMakeInWar } from '../scenarios/encirclement';
import { SCENARIOS } from '../scenarios/scenario';
import { THROUGH_THE_GARDENS } from '../scenarios/through-the-gardens';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { playThroughTheGardens } from '../testing/through-the-gardens-player';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { CITY_PARTS, flareStopsTurrets } from './through-the-gardens';

const { throughTheGardens, encirclement, units: UNITS, buildings: COSTS } = VALUES;

type Name = GardenPlace['name'];
const NAMES = GARDEN_PLACES.map(({ name }) => name);
const PARTS = CITY_PARTS.map(({ name }) => name as string);

const start = () => createMission({ scenario: THROUGH_THE_GARDENS, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const guardsOf = (state: MissionState, group: string) =>
  state.units.filter(({ guardPost }) => guardPost?.group === group);
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};
const mutationsOf = ({ living }: Unit) => living?.mutations ?? [];
const clinicOf = (state: MissionState, name: string) =>
  buildingsOfOutpost(state, name).filter(({ type }) => type === 'geneClinic');
const placeOf = (name: Name) => {
  const { x, y } = (GARDEN_PLACES.find((one) => one.name === name) as GardenPlace).middle;
  return { x: x + 0.5, y: y + 0.5 };
};

/** A finished building that nobody destroys. */
function build(state: MissionState, type: BuildingType, x: number, y: number): Building {
  const building = placeBuilding(state, type, 'blue', x, y, { finished: true });
  building.health = 1e9;
  return building;
}
/** A camp centre at the mark of the first goal, or in a garden. */
const centreAt = (state: MissionState, name?: Name): Building => {
  const { x, y } = name ? placeOf(name) : CAMP_MARK;
  return build(state, 'campCentre', x - 1.5, y - 1.5);
};

/** Without anybody who fights and any turret, and with a camp of the player's at the mark. */
function withCamp(): MissionState {
  const state = start();
  state.units = state.units.filter(
    ({ faction, type }) => faction === 'wildlife' && type !== 'nipper',
  );
  destroy(buildings(state, 'green', 'gunTurret'));
  centreAt(state);
  tick(state);
  return state;
}
/** Has the clinic of a garden destroyed, and a camp centre there. */
function take(state: MissionState, name: Name): Building {
  destroy(clinicOf(state, name));
  const centre = centreAt(state, name);
  tick(state);
  return centre;
}
/** Runs until some seconds after something happened, and some ticks. */
function runTo(state: MissionState, name: string, seconds: number, ticksMore = 0): void {
  const since = at(state, name);
  if (since === null || since === undefined) throw new Error(`${name} did not happen`);
  runTicks(state, since + secondsToTicks(seconds) + ticksMore - state.tick);
}

describe('the start of Through the gardens (REQ-WAR-013)', () => {
  it('can be opened by its name, and has the units and what can be made (AC-WAR-011.2)', () => {
    expect(SCENARIOS['throughTheGardens']).toBe(THROUGH_THE_GARDENS);
    const state = start();
    const own = state.units.filter(({ faction }) => faction === 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mainTank',
      'mobileCamp',
      'repairBot',
      'repairBot',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    expect(state.missionNumber).toBe(9);
    expect(state.canMake).toEqual(canMakeInWar(9));
    expect(state.canMake).toEqual(canMakeInWar(7));
    expect(state.resources.blue).toEqual(throughTheGardens.start);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.throughTheGardens;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it.each([
    ['first', [3, 1, 1, 1, 0], 3, 0],
    ['second', [2, 1, 2, 2, 0], 3, 1],
    ['third', [3, 1, 2, 3, 0], 5, 2],
    ['the city', [4, 1, 3, 3, 1], 8, 2],
  ])(
    'has the guards in values.md, %s (AC-WAR-013.3, AC-WAR-013.7)',
    (group, counts, turrets, mutations) => {
      const state = start();
      const groups = group === 'the city' ? PARTS : [group];
      const guards = groups.flatMap((name) => guardsOf(state, name));
      const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank', 'chimera'];
      expect(types.map((type) => countOf(guards, type))).toEqual(counts);
      expect(guards).toHaveLength(counts.reduce((sum, count) => sum + count, 0));
      const own = groups.flatMap((name) => buildingsOfOutpost(state, name));
      expect(own.filter(({ type }) => type === 'gunTurret')).toHaveLength(turrets);
      expect(own.filter(({ type }) => type === 'geneClinic')).toHaveLength(1);
      for (const guard of guards) {
        if (guard.living) expect(mutationsOf(guard), guard.type).toHaveLength(mutations);
      }
    },
  );

  it('has the head office and what raids need in one part of the city, and no camp centre', () => {
    const state = start();
    const office = buildingsOfOutpost(state, 'city').map(({ type }) => type);
    expect(office).toEqual(
      expect.arrayContaining(['headOffice', 'barracks', 'vehicleFactory', 'geneClinic']),
    );
    expect(buildings(state, 'green', 'fuelPlant')).toHaveLength(6);
    expect(buildings(state, 'green', 'radar')).toHaveLength(1);
    expect(buildings(state, 'green', 'campCentre')).toEqual([]);
  });

  it('has flares that only cut fuel (AC-WAR-013.2)', () => {
    const state = withCamp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 26.5, 105.5);
    run(state, throughTheGardens.firstFlare - 1);
    expect(flareStatus(state).phase).toBe('none');
    run(state, VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    expect(at(state, 'firstFlareAnnounced')).not.toBeNull();
    expect(squad.health).toBe(UNITS.rifleInfantry.health);
  });
});

describe('the gardens (AC-WAR-013.1, AC-WAR-013.4)', () => {
  it.each([
    [['first', 'second', 'third']],
    [['second', 'first', 'third']],
    [['third', 'second', 'first']],
    [['third', 'first', 'second']],
  ] as [Name[]][])('are taken in the order %s', (order) => {
    const state = withCamp();
    expect(at(state, 'campDeployed')).not.toBeNull();
    expect(current(state)).toEqual(['gardensTaken']);
    order.forEach((name, index) => {
      expect(goal(state, 'gardensTaken')?.count).toEqual({ now: index, needed: 3 });
      take(state, name);
      expect(at(state, `${name}Taken`)).toBe(state.tick);
    });
    expect(at(state, 'gardensTaken')).toBe(state.tick);
    expect(current(state)).toEqual(['headOfficeDestroyed']);
    const { x, y } = middleOf({ type: 'headOffice', ...CITY_PLACES.headOffice });
    expect(goal(state, 'headOfficeDestroyed')?.place).toEqual({ x, y });
  });

  it('are marked until they are taken, the nearest first', () => {
    const state = withCamp();
    expect(goal(state, 'gardensTaken')).toMatchObject({
      place: placeOf('first'),
      otherPlaces: [placeOf('second'), placeOf('third')],
    });
    take(state, 'second');
    expect(goal(state, 'gardensTaken')).toMatchObject({
      place: placeOf('first'),
      otherPlaces: [placeOf('third')],
    });
  });

  it.each([
    ['first', 'second'],
    ['second', 'third'],
    ['third', 'city'],
  ])('lose their guards to the next place: %s to %s (AC-WAR-013.6)', (name, next) => {
    const state = start();
    const guards = guardsOf(state, name).filter(({ living }) => living);
    destroy(clinicOf(state, name));
    tick(state);
    expect(guards.length).toBeGreaterThan(2);
    expect(guards.every(({ guardPost }) => guardPost?.group === next)).toBe(true);
    expect(at(state, 'guardsFellBack')).not.toBeNull();
    expect(at(state, 'clinicLostFirst')).not.toBeNull();
    // It isn't far to the chase limit of the next place, but nobody of the player's stops them.
    run(state, 150);
    expect(guards.every(({ guardPost }) => !guardPost?.fallingBack)).toBe(true);
    const group = state.guardGroups.find((one) => one.name === next);
    for (const guard of guards) {
      expect(distance(guard, group ?? guard)).toBeLessThanOrEqual(group?.chaseLimit ?? 0);
    }
  });

  it('get their guards from the third one to the first of all if the second is lost', () => {
    const state = start();
    destroy(clinicOf(state, 'second'));
    destroy(clinicOf(state, 'third'));
    tick(state);
    const [guard] = guardsOf(state, 'first').filter(({ living }) => living);
    destroy(clinicOf(state, 'first'));
    tick(state);
    expect(guard?.guardPost?.group).toBe('city');
  });
});

describe('the end of the mission (REQ-WAR-011)', () => {
  const office = (state: MissionState) => buildings(state, 'green', 'headOffice');

  it('comes after the ruins are searched', () => {
    const state = withCamp();
    for (const name of NAMES) take(state, name);
    const tank = createUnit(state, 'mainTank', 'blue', 26.5, 104.5);
    destroy(office(state));
    tick(state);
    expect(at(state, 'headOfficeDestroyed')).toBe(state.tick);
    expect(current(state)).toEqual(['ruinsSearched']);
    const { x, y } = middleOf({ type: 'headOffice', ...CITY_PLACES.headOffice });
    Object.assign(tank, { x, y: y + 3 });
    tick(state);
    expect(at(state, 'ruinsSearched')).toBe(state.tick);
    run(state, VALUES.headOffice.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('can come before a single garden is taken (AC-WAR-011.10)', () => {
    const state = withCamp();
    createUnit(state, 'mainTank', 'blue', 26.5, 104.5);
    destroy(office(state));
    tick(state);
    expect(current(state)).toEqual(['ruinsSearched']);
    // Nobody can lose it any more, and nobody comes (AC-WAR-011.8).
    destroy(buildings(state, 'blue'));
    run(state, throughTheGardens.firstRaid + 5);
    expect(at(state, 'missionLost')).toBeNull();
    expect(at(state, 'raidSent')).toBeNull();
    expect(state.result).toBeUndefined();
  });

  it('is lost without a camp centre and a mobile camp (AC-WAR-011.11)', () => {
    const state = start();
    tick(state);
    destroy(state.units.filter(({ type }) => type === 'mobileCamp'));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'missionLost')).toBe(state.tick);
  });

  it('goes on with another camp centre, or a mobile camp', () => {
    const state = withCamp();
    const [first] = buildings(state, 'blue', 'campCentre');
    take(state, 'first');
    destroy([first as Building]);
    tick(state);
    expect(at(state, 'campCentreLost')).toBe(state.tick);
    createUnit(state, 'mobileCamp', 'blue', 26.5, 104.5);
    destroy(buildings(state, 'blue'));
    run(state, 1);
    expect(state.result).toBeUndefined();
    // The garden stays taken.
    expect(goal(state, 'gardensTaken')?.count?.now).toBe(1);
  });
});

describe('the raids (AC-WAR-013.8)', () => {
  const { firstRaid, raidInterval, raids } = throughTheGardens;
  const targetOf = (state: MissionState) => state.raids.active.at(-1)?.targetId;
  /** Sends the raid of this turn. */
  function raidOf(state: MissionState, turn: number): Unit[] {
    runTo(state, 'campDeployed', firstRaid + turn * raidInterval, -1);
    destroy(raiders(state));
    tick(state);
    run(state, 8);
    return raiders(state);
  }
  function expectForce(units: Unit[], force: object) {
    for (const [type, count] of Object.entries(force)) {
      expect(countOf(units, type), type).toBe(count);
    }
  }

  it('come out of the city, larger with each garden that is taken', () => {
    const state = withCamp();
    runTo(state, 'campDeployed', firstRaid, -1);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
    const first = raidOf(state, 0);
    expect(first.every(({ y }) => y < 35)).toBe(true);
    expectForce(first, raids[0]);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
    take(state, 'first');
    expectForce(raidOf(state, 1), raids[1]);
    take(state, 'second');
    expectForce(raidOf(state, 2), raids[2]);
    take(state, 'third');
    expectForce(raidOf(state, 3), raids[2]);
    const sizes = raids.map((raid) => Object.values(raid).reduce((sum, count) => sum + count, 0));
    expect(sizes).toEqual([6, 8, 10]);
  });

  it('go for the camp centre that is nearest to the city, and then for the next', () => {
    const state = withCamp();
    const [atStart] = buildings(state, 'blue', 'campCentre');
    // Not the last that was made.
    const third = centreAt(state, 'third');
    centreAt(state, 'first');
    const units = raidOf(state, 0);
    expect(units.length).toBeGreaterThan(0);
    expect(targetOf(state)).toBe(third.id);
    destroy([third]);
    run(state, 1);
    const [, second] = buildings(state, 'blue', 'campCentre');
    expect(targetOf(state)).toBe(second?.id);
    destroy([second as Building]);
    run(state, 1);
    expect(targetOf(state)).toBe(atStart?.id);
  });

  it('end with the barracks', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    tick(state);
    expect(at(state, 'barracksLost')).toBe(state.tick);
    run(state, firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    expect(at(state, 'firstRaidSetOut')).toBeNull();
  });

  it('set out with everybody at their posts, but not beyond the most units (AC-WAR-011.12)', () => {
    const { mostUnits } = VALUES.headOffice;
    const ofGreen = (state: MissionState) =>
      state.units.filter(({ faction }) => faction === 'green').length;
    const later = (more: number) => {
      const state = start();
      // Nobody of the player's to fight with.
      state.units = state.units.filter(({ faction }) => faction === 'green');
      centreAt(state);
      for (let i = 0; i < more; i++) createUnit(state, 'mainTank', 'green', 40.5 + 2 * i, 40.5);
      run(state, firstRaid + 8);
      return state;
    };
    expect(ofGreen(later(0))).toBe(mostUnits);
    const crowded = later(1);
    expect(ofGreen(crowded)).toBe(ofGreen(start()) + 1);
    expect(at(crowded, 'firstRaidSetOut')).toBeNull();
  });
});

describe('the raids and guards who were let go (AC-WAR-013.8, AC-WAR-011.12)', () => {
  const { firstRaid, raids } = throughTheGardens;
  const sizeOf = (raid: object) =>
    Object.values(raid).reduce<number>((sum, count) => sum + Number(count), 0);

  it.each([
    ['the raid for one garden with room for it', 8, sizeOf(raids[1])],
    ['the smaller one with less room', 7, sizeOf(raids[0])],
    ['nobody without room for that either', 5, 0],
  ])('send %s', (_, room, expected) => {
    const state = withCamp();
    take(state, 'first');
    const { mostUnits } = VALUES.headOffice;
    // They stand far from everybody, in the city.
    for (let i = 0; i < mostUnits - room; i++) {
      createUnit(state, 'rocketInfantry', 'green', 40.5 + (i % 6), 18.5 + Math.floor(i / 6));
    }
    runTo(state, 'campDeployed', firstRaid + 8);
    expect(raiders(state)).toHaveLength(expected);
  });
});

describe('the fuel of the city (AC-WAR-013.10)', () => {
  /** How many plants have to be lost for a flare to stop all gun turrets, with so many gardens lost. */
  function plantsToLose(gardensLost: number): number {
    const state = start();
    for (const name of NAMES.slice(0, gardensLost)) destroy(buildingsOfOutpost(state, name));
    bringFlareForward(state, 0);
    for (let lost = 0; lost <= 6; lost++) {
      run(state, 0.1);
      const active = turretsActive(factionFuel(state, 'green'));
      expect(flareStopsTurrets(state)).toBe(!active);
      if (!active) return lost;
      destroy(buildings(state, 'green', 'fuelPlant').slice(0, 1));
    }
    return Infinity;
  }

  it('is just enough at the start, for the radar too', () => {
    const { production, need, efficiency } = factionFuel(start(), 'green');
    expect([production, need, efficiency]).toEqual([600, 600, 1]);
  });

  it('keeps the turrets going in a flare until one plant is lost, and more once gardens are', () => {
    expect([0, 1, 2, 3].map(plantsToLose)).toEqual([1, 1, 2, 4]);
  });

  it('is spoken of while more plants have to be lost', () => {
    const state = withCamp();
    for (const name of NAMES) destroy(buildingsOfOutpost(state, name));
    tick(state);
    destroy(buildings(state, 'green', 'fuelPlant').slice(0, 1));
    tick(state);
    expect(at(state, 'plantLost')).toBe(state.tick);
    // At the start, one is enough for a flare to stop them.
    const early = start();
    destroy(buildings(early, 'green', 'fuelPlant').slice(0, 1));
    run(early, 1);
    expect(at(early, 'plantLost')).toBeNull();
    // It isn't news any more when the gardens fall later, but the next plant is.
    for (const name of NAMES) destroy(buildingsOfOutpost(early, name));
    run(early, 1);
    expect(at(early, 'plantLost')).toBeNull();
    destroy(buildings(early, 'green', 'fuelPlant').slice(0, 1));
    tick(early);
    expect(at(early, 'plantLost')).toBe(early.tick);
  });
});

describe('the wildlife (AC-WAR-013.9)', () => {
  const nippers = ({ units }: MissionState) => units.filter(({ type }) => type === 'nipper');

  it('comes for the camp in each garden that is taken, more with each', () => {
    const state = withCamp();
    const { delay } = throughTheGardens.packs;
    const counts = NAMES.map((name) => {
      const centre = take(state, name);
      runTo(state, `${name}Taken`, delay, 1);
      const own = nippers(state);
      expect(state.packs.every(({ targetId }) => targetId === centre.id)).toBe(true);
      destroy(own);
      tick(state);
      return own.length;
    });
    expect(counts).toEqual([5, 6, 10]);
    // They came for the camps, and nobody speaks of a harvester.
    expect(at(state, 'firstPackSeen')).toBeNull();
  });

  it('has two calm slabs, which are spoken of', () => {
    const state = start();
    const [slab] = state.units.filter(({ type }) => type === 'slab');
    tick(state);
    expect(at(state, 'slabSeen')).toBeNull();
    createUnit(state, 'scoutVehicle', 'blue', (slab?.x ?? 0) - 5, slab?.y ?? 0);
    run(state, 0.2);
    expect(at(state, 'slabSeen')).not.toBeNull();
  });

  it('comes for harvesters too, and is spoken of when it is seen', () => {
    const state = withCamp();
    build(state, 'fuelPlant', 19, 110);
    build(state, 'substrateRefinery', 18, 113);
    const harvester = createUnit(state, 'harvester', 'blue', 17.5, 112.5);
    harvester.health = 1e9;
    for (let left = 600; left > 0 && at(state, 'firstPackSeen') === null; left--) run(state, 1);
    expect(at(state, 'firstPackSeen')).not.toBeNull();
  });
});

describe('what the radio tells of the city (AC-WAR-011.9)', () => {
  it('is told as it is seen and lost', () => {
    const state = start();
    const scout = createUnit(state, 'scoutVehicle', 'blue', 35.5, 38.5);
    scout.health = 1e9;
    run(state, 0.2);
    expect(at(state, 'citySeen')).not.toBeNull();
    expect(at(state, 'radarSeen')).toBeNull();
    const { x, y } = CITY_PLACES.radar;
    Object.assign(scout, { x: x + 1, y: y + 3.5 });
    run(state, 0.2);
    expect(at(state, 'radarSeen')).not.toBeNull();
    destroy(buildings(state, 'green', 'radar'));
    run(state, 0.2);
    expect(at(state, 'radarLost')).not.toBeNull();
    const [chimera] = state.units.filter(({ type }) => type === 'chimera');
    expect(at(state, 'chimeraSeen')).toBeNull();
    Object.assign(scout, { x: (chimera?.x ?? 0) + 2, y: chimera?.y });
    run(state, 0.2);
    expect(at(state, 'chimeraSeen')).not.toBeNull();
    const [office] = buildings(state, 'green', 'headOffice') as [Building];
    office.health = COSTS.headOffice.health / 2;
    destroy(state.units.filter(({ faction }) => faction !== 'green' && faction !== 'blue'));
    tick(state);
    expect(at(state, 'headOfficeWeak')).toBeNull();
    office.health--;
    tick(state);
    expect(at(state, 'headOfficeWeak')).not.toBeNull();
  });

  it('is not told of guards who come from a garden and belong to the city already', () => {
    const state = start();
    const { x, y } = placeOf('third');
    const scout = createUnit(state, 'scoutVehicle', 'blue', x, y + 3);
    scout.health = 1e9;
    destroy(clinicOf(state, 'second'));
    destroy(clinicOf(state, 'third'));
    run(state, 1);
    expect(guardsOf(state, 'city').some(({ guardPost }) => guardPost?.fallingBack)).toBe(true);
    expect(at(state, 'gardenSeen')).not.toBeNull();
    expect(at(state, 'citySeen')).toBeNull();
  });

  it('is not told any more once it has given up', () => {
    const state = withCamp();
    createUnit(state, 'mainTank', 'blue', 26.5, 104.5);
    destroy(buildings(state, 'green'));
    run(state, 1);
    for (const name of ['radarLost', 'barracksLost', 'plantLost', 'clinicLostFirst']) {
      expect(at(state, name), name).toBeNull();
    }
  });
});

describe('a player who has nothing left (AC-WAR-013.5)', () => {
  /** Leaves the player without means, and gives what they are given after a while. */
  function given(state: MissionState) {
    destroy(state.units.filter(({ type, faction }) => type === 'harvester' && faction === 'blue'));
    run(state, 0.1);
    state.resources.blue = { substrate: 0, water: 0 };
    run(state, encirclement.advance + 1);
    return state.resources.blue;
  }

  it('is given what it takes to have somebody who can fight, without any ice', () => {
    const state = withCamp();
    expect(given(state).substrate).toBe(COSTS.fuelPlant.substrate);
    build(state, 'fuelPlant', 19, 110);
    build(state, 'substrateRefinery', 18, 113);
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
    build(state, 'barracks', 27, 107);
    expect(given(state).water).toBe(UNITS.rocketInfantry.water);
  });

  it('is given a vehicle factory and a mobile camp, until each garden has a camp centre', () => {
    const state = withCamp();
    createUnit(state, 'rifleInfantry', 'blue', 26.5, 104.5);
    build(state, 'fuelPlant', 19, 110);
    build(state, 'substrateRefinery', 18, 113);
    expect(given(state).substrate).toBe(COSTS.vehicleFactory.substrate);
    build(state, 'vehicleFactory', 23, 114);
    const { substrate, water } = UNITS.mobileCamp;
    expect(given(state)).toEqual({ substrate, water });
    const camp = createUnit(state, 'mobileCamp', 'blue', 26.5, 103.5);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
    destroy([camp]);
    take(state, 'first');
    take(state, 'second');
    expect(given(state)).toEqual({ substrate, water });
    // The clinic there still stands, but the camp centre does as well.
    centreAt(state, 'third');
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
  });

  it('is given nothing once the city has given up', () => {
    const state = withCamp();
    createUnit(state, 'mech', 'blue', 26.5, 104.5);
    destroy(buildings(state, 'green', 'headOffice'));
    tick(state);
    expect(given(state)).toEqual({ substrate: 0, water: 0 });
  });
});

describe('Through the gardens, played to its end (AC-WAR-011.1, AC-WAR-013.11)', () => {
  const minutes = secondsToTicks(60);

  it('is won by somebody who knows it, without research, boosts or hub buildings', () => {
    const seen = new Set<string>();
    const fellBack = new Set<number>();
    const state = playThroughTheGardens(
      { tanks: [4, 8, 10, 14], clinicFirst: true, ticks: 26 * minutes },
      ({ events, units }) => {
        for (const event of events) if (event.type === 'happened') seen.add(event.name);
        for (const { id, guardPost } of units) if (guardPost?.fallingBack) fellBack.add(id);
      },
    );
    expect(state.result?.outcome).toBe('won');
    // A script needs a good part less than a player, and this one knows where everything is.
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(14);
    expect(length).toBeLessThan(24);
    // Some guards run for the next place. This army shoots most of them on the way (D-60.37).
    expect(fellBack.size).toBeGreaterThan(4);
    for (const name of [
      'firstPackSeen',
      'firstRaidSetOut',
      'gardenSeen',
      'guardsFellBack',
      'clinicLostFirst',
      'gardensTaken',
      'citySeen',
      'chimeraSeen',
      'headOfficeDestroyed',
    ]) {
      expect(seen, name).toContain(name);
    }
  }, 60_000);

  it('is lost by somebody who only waits', () => {
    const state = start();
    const [camp] = state.units.filter(({ type }) => type === 'mobileCamp') as [Unit];
    Object.assign(camp, { x: CAMP_MARK.x, y: CAMP_MARK.y });
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    run(state, 16 * 60);
    expect(state.result?.outcome).toBe('lost');
  }, 60_000);
});
