import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks } from '../clock';
import { flareStatus } from '../economy/flares';
import { buildingsOfOutpost } from '../enemy/guards';
import { DEPOSITS } from '../map/hostile-takeover-map';
import { createMission, type MissionState, tick } from '../mission';
import { WAR_CAN_MAKE } from '../scenarios/encirclement';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from '../scenarios/hostile-takeover';
import { SCENARIOS } from '../scenarios/scenario';
import { playHostileTakeover } from '../testing/hostile-takeover-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE } from './dialogue';
import { guardsOfPump } from './hostile-takeover';
import { CAMP_GUARDS } from './shinsei-camp';

const { hostileTakeover, geneClinic } = VALUES;
const [WEST, MIDDLE, EAST] = DEPOSITS;
type Deposit = (typeof DEPOSITS)[number];

const start = () => createMission({ scenario: HOSTILE_TAKEOVER_HARDER, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const guardsAt = ({ units }: MissionState, group: string) =>
  units.filter(({ guardPost }) => guardPost?.group === group);
const mutationsOf = (units: readonly Unit[]) =>
  units.flatMap(({ living }) => (living ? [living.mutations.length] : []));
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};
/** The one that belongs to the pump of a deposit, or to the camp. */
const clinicAt = (state: MissionState, group: string) =>
  buildingsOfOutpost(state, group).find(({ type }) => type === 'geneClinic') as Building;
const campClinic = (state: MissionState) => clinicAt(state, CAMP_GUARDS);
const pumpClinics = (state: MissionState) =>
  [MIDDLE, EAST].map((deposit) => clinicAt(state, guardsOfPump(deposit)));

/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) expect(countOf(units, type), type).toBe(count);
}

/** A camp that nobody destroys, and nobody of Shinsei's who guards a place. */
function withoutGuards(): MissionState {
  const state = start();
  state.units = [];
  placeBuilding(state, 'campCentre', 'blue', 16, 29, { finished: true });
  placeBuilding(state, 'vehicleFactory', 'blue', 18, 25, { finished: true });
  buildings(state, 'blue').forEach((one) => (one.health = 1e9));
  destroy(buildings(state, 'green', 'gunTurret'));
  tick(state);
  return state;
}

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
const pumpOn = (state: MissionState, { pump }: Deposit) =>
  buildings(state, 'green', 'waterPump').find(
    ({ x, y }) => x === pump.x && y === pump.y,
  ) as Building;

/** The units of the first raid, shortly after it set out. */
function firstRaidOf(state: MissionState): Unit[] {
  run(state, hostileTakeover.firstRaid + 3);
  expect(at(state, 'firstRaidSetOut')).not.toBeNull();
  return raiders(state);
}

describe('the start of the harder Hostile takeover (REQ-WAR-009)', () => {
  it('is the harder version of the same mission, on the same map and as mission 7', () => {
    expect(SCENARIOS['hostileTakeoverHarder']).toBe(HOSTILE_TAKEOVER_HARDER);
    const { story, harder, map, resources } = HOSTILE_TAKEOVER_HARDER;
    expect({ story, harder }).toEqual({ story: 'hostileTakeover', harder: true });
    expect(map).toBe(HOSTILE_TAKEOVER.map);
    expect(resources).toEqual(HOSTILE_TAKEOVER.resources);
    const own = ({ units }: typeof HOSTILE_TAKEOVER) =>
      units.filter(({ faction }) => faction === 'blue');
    expect(own(HOSTILE_TAKEOVER_HARDER)).toEqual(own(HOSTILE_TAKEOVER));
    const state = start();
    expect(state.missionNumber).toBe(7);
    // The shield carrier comes with mission 7 (AC-WAR-005.2).
    expect(state.canMake?.units).toEqual([...WAR_CAN_MAKE.units, 'shieldCarrier']);
  });

  it.each([
    ['west', guardsOfPump(WEST), [3, 0, 1, 0], 0],
    ['middle', guardsOfPump(MIDDLE), [3, 1, 3, 0], 1],
    ['east', guardsOfPump(EAST), [3, 2, 3, 1], 2],
    ['camp', CAMP_GUARDS, [3, 2, 2, 3], 3],
  ])('has the guards and turrets in values.md, %s (AC-WAR-009.3)', (_, group, counts, turrets) => {
    const state = start();
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank'];
    expect(types.map((type) => countOf(guardsAt(state, group), type))).toEqual(counts);
    const own = buildingsOfOutpost(state, group).filter(({ type }) => type === 'gunTurret');
    expect(own).toHaveLength(turrets);
  });

  it('has the living guards of the middle and the east pump mutated once, and no others (AC-WAR-009.2)', () => {
    const state = start();
    const found = (group: string) => mutationsOf(guardsAt(state, group));
    expect(found(guardsOfPump(MIDDLE))).toEqual(Array(7).fill(1));
    expect(found(guardsOfPump(EAST))).toEqual(Array(8).fill(1));
    expect(found(guardsOfPump(WEST))).toEqual(Array(4).fill(0));
    expect(found(CAMP_GUARDS)).toEqual(Array(7).fill(0));
  });

  it('has a clinic at the two pumps and in the camp, within reach of the pump (AC-WAR-009.1)', () => {
    const state = start();
    expect(buildings(state, 'green', 'geneClinic')).toHaveLength(3);
    expect(campClinic(state)).toBeDefined();
    pumpClinics(state).forEach((clinic, index) => {
      const pump = pumpOn(state, [MIDDLE, EAST][index] as Deposit);
      const [a, b] = [middleOf(clinic), middleOf(pump)];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(geneClinic.reach + 1);
    });
  });
});

describe('the fuel of the clinics (AC-WAR-009.1)', () => {
  /** In the middle of the first flare, with so many fuel plants of Shinsei's lost before. */
  function inFlare(lost: number): MissionState {
    const state = withoutGuards();
    destroy(buildings(state, 'green', 'fuelPlant').slice(0, lost));
    run(state, hostileTakeover.firstFlare + VALUES.flares.warning + 3);
    expect(flareStatus(state).phase).toBe('under way');
    return state;
  }

  it('is enough for all three, also during a flare', () => {
    expect(buildings(start(), 'green', 'fuelPlant')).toHaveLength(4);
    expect(workingClinics(withoutGuards())).toHaveLength(3);
    // With the turrets, which need fuel too.
    const state = start();
    run(state, 1);
    expect(workingClinics(state)).toHaveLength(3);
  });

  it('stops all of them in a flare once a plant is lost, and only then', () => {
    // The turrets count, so that all of Shinsei's needs are there.
    const withTurrets = (lost: number) => {
      const state = start();
      placeBuilding(state, 'campCentre', 'blue', 16, 29, { finished: true });
      buildings(state, 'blue').forEach((one) => (one.health = 1e9));
      destroy(buildings(state, 'green', 'fuelPlant').slice(0, lost));
      run(state, hostileTakeover.firstFlare - 1);
      expect(workingClinics(state), 'before').toHaveLength(3);
      run(state, VALUES.flares.warning + 4);
      expect(flareStatus(state).phase).toBe('under way');
      return state;
    };
    expect(workingClinics(withTurrets(0))).toHaveLength(3);
    expect(workingClinics(withTurrets(1))).toEqual([]);
  });

  it('stops all of them when most plants are lost', () => {
    expect(workingClinics(inFlare(3))).toEqual([]);
  });
});

describe('the raids (AC-WAR-009.2, AC-WAR-009.3)', () => {
  const { harderRaid, harderTakeBack, takeBackDelay, harderWave, waveTimes } = hostileTakeover;

  it('are larger, and have a mutation from the first on', () => {
    const units = firstRaidOf(withoutGuards());
    expectForce(units, harderRaid);
    expect(mutationsOf(units)).toEqual(Array(6).fill(1));
  });

  it.each([
    ['destroyed', (state: MissionState) => destroy(pumpClinics(state))],
    [
      'hijacked',
      (state: MissionState) => pumpClinics(state).forEach((clinic) => hijack(state, clinic)),
    ],
  ])('keep it when the clinics at the pumps are %s', (_, stop) => {
    const state = withoutGuards();
    stop(state);
    tick(state);
    expect(workingClinics(state)).toHaveLength(1);
    expect(at(state, 'campClinicLost')).toBeNull();
    expect(mutationsOf(firstRaidOf(state))).toEqual(Array(6).fill(1));
  });

  it.each([
    ['destroyed', (state: MissionState) => destroy([campClinic(state)])],
    ['hijacked', (state: MissionState) => hijack(state, campClinic(state))],
  ])('have none once the clinic in the camp is %s, although two others work', (_, stop) => {
    const state = withoutGuards();
    stop(state);
    tick(state);
    expect(workingClinics(state)).toHaveLength(2);
    expect(at(state, 'campClinicLost')).not.toBeNull();
    const units = firstRaidOf(state);
    expectForce(units, harderRaid);
    expect(mutationsOf(units)).toEqual(Array(6).fill(0));
  });

  it('have more who come for a pump, and more in the counter-attack, without mutations', () => {
    const state = withoutGuards();
    hijack(state, pumpOn(state, WEST));
    run(state, takeBackDelay + 3);
    expectForce(raiders(state), harderTakeBack);
    expect(mutationsOf(raiders(state)).every((count) => count === 0)).toBe(true);
    destroy(raiders(state));
    for (const deposit of [MIDDLE, EAST]) hijack(state, pumpOn(state, deposit));
    run(state, 0.1);
    const since = at(state, 'pumpsTaken') as number;
    expect(since).not.toBeNull();
    // Nobody else sets out then.
    destroy(buildings(state, 'green', 'barracks'));
    for (const time of waveTimes) {
      runTicks(state, since + secondsToTicks(time) - state.tick - 1);
      destroy(raiders(state));
      run(state, 3);
      expectForce(raiders(state), harderWave);
      expect(mutationsOf(raiders(state)).every((count) => count === 0)).toBe(true);
    }
  });
});

describe('what is said about the clinics', () => {
  it('is that one is lost, and that all are only when the last is gone', () => {
    const state = withoutGuards();
    const [middle, east] = pumpClinics(state) as [Building, Building];
    expect(at(state, 'firstClinicLost')).toBeNull();
    destroy([middle]);
    tick(state);
    const first = at(state, 'firstClinicLost');
    expect(first).not.toBeNull();
    destroy([campClinic(state)]);
    tick(state);
    expect(at(state, 'campClinicLost')).not.toBeNull();
    expect(at(state, 'clinicLost')).toBeNull();
    destroy([east]);
    tick(state);
    expect(at(state, 'clinicLost')).not.toBeNull();
    expect(at(state, 'firstClinicLost')).toBe(first);
  });

  it('is nothing about others that are left, or raids that come, when there are none', () => {
    const said = (name: string) =>
      DIALOGUE.hostileTakeover.radio.find(({ when }) => when === name)?.tooLate;
    const state = withoutGuards();
    destroy(pumpClinics(state));
    tick(state);
    expect(said('firstClinicLost')?.(state)).toBe(false);
    destroy([campClinic(state)]);
    tick(state);
    expect(said('firstClinicLost')?.(state)).toBe(true);
    expect(said('campClinicLost')?.(state)).toBe(false);
    destroy(buildings(state, 'green', 'barracks'));
    tick(state);
    expect(said('campClinicLost')?.(state)).toBe(true);
  });

  it('is only the old message in the normal version', () => {
    const state = createMission({ scenario: HOSTILE_TAKEOVER, seed: 1 });
    tick(state);
    destroy(buildings(state, 'green', 'geneClinic'));
    run(state, 0.2);
    expect(at(state, 'clinicLost')).not.toBeNull();
    expect(at(state, 'firstClinicLost')).toBeNull();
    expect(at(state, 'campClinicLost')).toBeNull();
  });
});

describe('a clinic at a pump (AC-WAR-009.4)', () => {
  it('is fired at by units, and the pump beside it is not', () => {
    const state = withoutGuards();
    const [clinic] = pumpClinics(state) as [Building];
    const pump = pumpOn(state, MIDDLE);
    const { x, y } = middleOf(clinic);
    createUnit(state, 'mainTank', 'blue', x, y + 3);
    run(state, 5);
    expect(clinic.health).toBeLessThan(VALUES.buildings.geneClinic.health);
    expect(pump.health).toBe(VALUES.buildings.waterPump.health);
  });
});

describe('the harder Hostile takeover, played to its end (AC-WAR-005.1, AC-WAR-005.5)', () => {
  const minutes = secondsToTicks(60);
  const play = (tanks: readonly [number, number, number], time: number) =>
    playHostileTakeover({ scenario: HOSTILE_TAKEOVER_HARDER, tanks, ticks: time * minutes });

  it('is won without research, boosts or hub buildings', () => {
    const state = play([2, 6, 9], 25);
    expect(state.result?.outcome).toBe('won');
    expect(state.bonuses).toEqual([]);
    expect(at(state, 'shieldCarrierOffered')).toBe(at(state, 'factoryBuilt'));
    expect(at(state, 'newMeansOffered')).toBeNull();
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(9);
    expect(length).toBeLessThan(20);
  }, 20_000);
});
