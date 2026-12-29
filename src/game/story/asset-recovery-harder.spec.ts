import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { secondsToTicks } from '../clock';
import { flareStatus } from '../economy/flares';
import { factionFuel, turretsActive } from '../economy/fuel';
import { buildingsOfOutpost } from '../enemy/guards';
import { SETTLEMENTS } from '../map/asset-recovery-map';
import { createMission, type MissionState, tick } from '../mission';
import { ASSET_RECOVERY, ASSET_RECOVERY_HARDER } from '../scenarios/asset-recovery';
import { SCENARIOS } from '../scenarios/scenario';
import { playAssetRecovery } from '../testing/asset-recovery-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { guardsOfSettlement } from './asset-recovery';
import { DIALOGUE } from './dialogue';
import { CAMP_GUARDS } from './shinsei-camp';

const { assetRecovery, workers: WORKERS } = VALUES;
const [WEST, SOUTH, EAST] = SETTLEMENTS;
type Settlement = (typeof SETTLEMENTS)[number];

const start = () => createMission({ scenario: ASSET_RECOVERY_HARDER, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const remove = (state: MissionState, unit: Unit) =>
  state.units.splice(state.units.indexOf(unit), 1);
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};
/** Expects as many units of each type as a force has. */
function expectForce(units: Unit[], force: object) {
  for (const [type, count] of Object.entries(force)) expect(countOf(units, type), type).toBe(count);
}

function groupOf(state: MissionState, { home }: Settlement): Unit {
  const group = state.units.find(
    ({ workers }) => workers?.home.x === home.x + 0.5 && workers.home.y === home.y + 0.5,
  );
  if (!group) throw new Error('that group is gone');
  return group;
}

/** A camp centre that nobody destroys, the workers, and nobody of Shinsei's who guards a place. */
function withCamp(): MissionState {
  const state = start();
  state.units = state.units.filter(({ workers }) => workers);
  destroy(buildings(state, 'green', 'gunTurret'));
  placeBuilding(state, 'campCentre', 'blue', 17, 40, { finished: true }).health = 1e9;
  tick(state);
  return state;
}

/** Has a group join the player, and returns the soldier beside it. */
function join(state: MissionState, group: Unit): Unit {
  const soldier = createUnit(state, 'rifleInfantry', 'blue', group.x + 1, group.y);
  soldier.health = 1e9;
  for (let left = secondsToTicks(10); left > 0 && group.faction !== 'blue'; left--) tick(state);
  expect(group.faction).toBe('blue');
  return soldier;
}

/** Keeps a soldier beside a group for a while, or until it is in the camp. */
function escort(state: MissionState, group: Unit, soldier: Unit, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && state.units.includes(group); left--) {
    Object.assign(soldier, { x: group.x + 1, y: group.y });
    tick(state);
  }
}

describe('the start of the harder Asset recovery (AC-WAR-006.9)', () => {
  it('is the harder version of the same mission, on the same map and as mission 8', () => {
    expect(SCENARIOS['assetRecoveryHarder']).toBe(ASSET_RECOVERY_HARDER);
    const { story, harder, map, resources } = ASSET_RECOVERY_HARDER;
    expect({ story, harder }).toEqual({ story: 'assetRecovery', harder: true });
    expect(map).toBe(ASSET_RECOVERY.map);
    expect(resources).toEqual(ASSET_RECOVERY.resources);
    const kept = ({ units }: typeof ASSET_RECOVERY) =>
      units.filter(({ faction, type }) => faction === 'blue' || type === 'workers');
    expect(kept(ASSET_RECOVERY_HARDER)).toEqual(kept(ASSET_RECOVERY));
    const state = start();
    expect(state.missionNumber).toBe(8);
    expect(state.workersGoBack).toBe(true);
  });

  it.each([
    ['west', guardsOfSettlement(WEST), [2, 1, 0, 0], 1],
    ['south', guardsOfSettlement(SOUTH), [3, 1, 2, 0], 1],
    ['east', guardsOfSettlement(EAST), [4, 2, 2, 2], 2],
    ['camp', CAMP_GUARDS, [3, 2, 2, 3], 3],
  ])('has the guards and turrets in values.md, %s', (_, group, counts, turrets) => {
    const state = start();
    const guards = state.units.filter(({ guardPost }) => guardPost?.group === group);
    const types = ['augmentedTrooper', 'rocketInfantry', 'tamedBeast', 'mainTank'];
    expect(types.map((type) => countOf(guards, type))).toEqual(counts);
    const guns = buildingsOfOutpost(state, group).filter(({ type }) => type === 'gunTurret');
    expect(guns).toHaveLength(turrets);
  });

  it('has turrets and a clinic that work through a flare, and not with a plant lost (D-58.52)', () => {
    const inFlare = (plantsLost: number) => {
      const state = start();
      placeBuilding(state, 'campCentre', 'blue', 17, 40, { finished: true }).health = 1e9;
      destroy(buildings(state, 'green', 'fuelPlant').slice(0, plantsLost));
      run(state, assetRecovery.firstFlare + VALUES.flares.warning + 3);
      expect(flareStatus(state).phase).toBe('under way');
      const clinics = workingClinics(state).length;
      return { turrets: turretsActive(factionFuel(state, 'green')), clinics };
    };
    expect(inFlare(0)).toEqual({ turrets: true, clinics: 1 });
    expect(inFlare(1)).toEqual({ turrets: false, clinics: 0 });
  });
});

describe('the way home (AC-WAR-006.9, AC-UNT-018.6)', () => {
  it('leads into the camp with an escort', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    const west = groupOf(state, WEST);
    const soldier = join(state, west);
    escort(state, west, soldier, 120);
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
    expect(at(state, 'groupAlone')).toBeNull();
    expect(at(state, 'groupTakenBack')).toBeNull();
  });

  it('is turned round on when the escort is killed, after a warning, and can be begun again', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    const west = groupOf(state, WEST);
    const soldier = join(state, west);
    escort(state, west, soldier, 8);
    expect(at(state, 'groupAlone')).toBeNull();
    soldier.health = 0;
    run(state, WORKERS.timeToGoBack - 0.5);
    expect(at(state, 'groupAlone')).not.toBeNull();
    expect(west.faction).toBe('blue');
    run(state, 1);
    expect(west.faction).toBe('green');
    expect(at(state, 'groupTakenBack')).not.toBeNull();
    // Without anybody of Shinsei's near, it walks all the way back.
    run(state, 60);
    const { home } = west.workers ?? { home: { x: 0, y: 0 } };
    expect(Math.hypot(west.x - home.x, west.y - home.y)).toBeLessThan(1.5);
    escort(state, west, join(state, west), 120);
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
  });

  it('goes on when somebody is beside them again in time', () => {
    const state = withCamp();
    destroy(buildings(state, 'green', 'barracks'));
    const west = groupOf(state, WEST);
    remove(state, join(state, west));
    run(state, WORKERS.timeToGoBack - 1);
    const said = DIALOGUE.assetRecovery.radio.find(({ when }) => when === 'groupAlone');
    expect(at(state, 'groupAlone')).not.toBeNull();
    expect(said?.tooLate?.(state)).toBe(false);
    const other = createUnit(state, 'mainTank', 'blue', west.x + 2, west.y);
    tick(state);
    // Dietz no longer warns of it then (D-58.53).
    expect(said?.tooLate?.(state)).toBe(true);
    escort(state, west, other, 120);
    expect(at(state, 'groupTakenBack')).toBeNull();
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
  });

  /** Leaves a group alone so many tiles from where it goes into the camp centre. */
  function leftAlone(tiles: number): MissionState {
    const state = withCamp();
    const west = groupOf(state, WEST);
    remove(state, join(state, west));
    const [camp] = buildings(state, 'blue', 'campCentre') as [Building];
    const { x, y } = middleOf(camp);
    const edge = VALUES.buildings.campCentre.size.width / 2 + WORKERS.door;
    Object.assign(west, { x: x + edge + tiles, y });
    run(state, WORKERS.timeToGoBack + 1);
    return state;
  }

  it('ends in the camp for one that is left alone just before it, and not for one farther away', () => {
    const near = leftAlone(1);
    expect(at(near, 'firstGroupSafe')).not.toBeNull();
    expect(at(near, 'groupTakenBack')).toBeNull();
    const reach = VALUES.units.workers.speed * WORKERS.timeToGoBack;
    const far = leftAlone(reach + 1);
    expect(at(far, 'firstGroupSafe')).toBeNull();
    expect(at(far, 'groupTakenBack')).not.toBeNull();
  });

  it('needs no escort in the normal version, and nobody speaks of one', () => {
    const state = createMission({ scenario: ASSET_RECOVERY, seed: 1 });
    state.units = state.units.filter(({ workers }) => workers);
    destroy(buildings(state, 'green', 'gunTurret'));
    destroy(buildings(state, 'green', 'barracks'));
    placeBuilding(state, 'campCentre', 'blue', 17, 40, { finished: true });
    const west = groupOf(state, WEST);
    remove(state, join(state, west));
    run(state, 120);
    expect(at(state, 'firstGroupSafe')).not.toBeNull();
    expect(at(state, 'groupAlone')).toBeNull();
  });
});

describe('who Shinsei send (AC-WAR-006.9)', () => {
  const { firstRaid, harderRaid, forGroupDelay, harderForGroup } = assetRecovery;

  it('are more in a raid', () => {
    const state = withCamp();
    run(state, firstRaid + 5);
    expect(at(state, 'firstRaidSetOut')).not.toBeNull();
    expectForce(raiders(state), harderRaid);
  });

  it('are more for a group, and for the camp when it is safe', () => {
    const state = withCamp();
    const east = groupOf(state, EAST);
    const soldier = join(state, east);
    escort(state, east, soldier, forGroupDelay + 3);
    expectForce(raiders(state), harderForGroup);
    expect(state.raids.active[0]?.targetId).toBe(east.id);

    const safe = withCamp();
    const west = groupOf(safe, WEST);
    remove(safe, join(safe, west));
    Object.assign(west, { x: 21, y: 41.5 });
    run(safe, forGroupDelay + 3);
    expect(at(safe, 'firstGroupSafe')).not.toBeNull();
    expectForce(raiders(safe), harderForGroup);
  });

  it('are more in the last attack, with a chimera that has its mutations and is spoken of', () => {
    const state = withCamp();
    for (const settlement of SETTLEMENTS) {
      const { houses } = settlement;
      const scout = createUnit(state, 'scoutVehicle', 'blue', houses.x - 6.5, houses.y + 3.5);
      const group = groupOf(state, settlement);
      remove(state, join(state, group));
      remove(state, scout);
      Object.assign(group, { x: 21, y: 41.5 });
      run(state, 0.2);
    }
    expect(at(state, 'groupsBack')).not.toBeNull();
    run(state, assetRecovery.lastAttackDelay + 3);
    expectForce(raiders(state), assetRecovery.harderLastAttack);
    const chimera = raiders(state).find(({ type }) => type === 'chimera') as Unit;
    expect(chimera.living?.mutations).toEqual(VALUES.chimeraMutations);
    expect(at(state, 'chimeraSeen')).toBeNull();
    createUnit(state, 'scoutVehicle', 'blue', chimera.x - 4, chimera.y).health = 1e9;
    run(state, 0.2);
    expect(at(state, 'chimeraSeen')).not.toBeNull();
    // It is part of the attack that has to be beaten.
    destroy(raiders(state).filter((unit) => unit !== chimera));
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).toBeNull();
    destroy([chimera]);
    run(state, 0.2);
    expect(at(state, 'lastAttackBeaten')).not.toBeNull();
  });
});

describe('the harder Asset recovery, played to its end (AC-WAR-005.1, AC-WAR-006.9)', () => {
  const minutes = secondsToTicks(60);

  it('is won by somebody who goes with each group', () => {
    const seen = new Set<string>();
    const state = playAssetRecovery(
      { scenario: ASSET_RECOVERY_HARDER, tanks: [3, 7, 10], ticks: 25 * minutes },
      ({ events }) => {
        for (const event of events) if (event.type === 'happened') seen.add(event.name);
      },
    );
    expect(state.result?.outcome).toBe('won');
    const length = (state.result?.ticks ?? 0) / minutes;
    expect(length).toBeGreaterThan(9);
    expect(length).toBeLessThan(18);
    for (const name of ['pursuersSetOut', 'firstRaidSetOut', 'lastAttackSeen', 'chimeraSeen']) {
      expect(seen, name).toContain(name);
    }
  }, 20_000);

  /** An army that is large enough, but never goes with a group. */
  const alone = { tanks: [3, 7, 10], ticks: 14 * minutes, escorts: false } as const;

  it('is not won by somebody who lets the groups walk alone', () => {
    const state = playAssetRecovery({ ...alone, scenario: ASSET_RECOVERY_HARDER });
    expect(at(state, 'firstGroupJoined')).not.toBeNull();
    expect(at(state, 'groupTakenBack')).not.toBeNull();
    expect(at(state, 'firstGroupSafe')).toBeNull();
    expect(state.result?.outcome).not.toBe('won');
  }, 20_000);

  it('is won in the normal version by the same player', () => {
    expect(playAssetRecovery(alone).result?.outcome).toBe('won');
  }, 20_000);

  it('has a script that knows every message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    expect(names).toEqual(
      expect.arrayContaining(DIALOGUE.assetRecovery.radio.map(({ when }) => when)),
    );
  });
});
