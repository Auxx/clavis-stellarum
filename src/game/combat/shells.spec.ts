import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { PRODUCES, unitsMadeIn } from '../buildings/production';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import type { ShellLanded } from '../events';
import { type Faction, FACTIONS, type Side } from '../faction';
import { type MissionState, tick } from '../mission';
import { addGuard, addGuardGroup } from '../testing/guards';
import { sendPack } from '../wildlife/packs';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { standDeployed } from '../units/mech';
import { repairedBy } from '../units/repair';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, type UnitType, VALUES, WEAPON_TYPES } from '../values';
import { canSee } from '../vision';
import { rangeOf } from './weapons';

/** 40 by 12 tiles of open ground. */
const OPEN = ['B'.padEnd(40, '.'), ...Array<string>(11).fill('.'.repeat(40))];
const FLIGHT = secondsToTicks(VALUES.weapons.artillery.shell.flightTime);
const LOADING = secondsToTicks(VALUES.weapons.artillery.timeBetweenShots);
/** What one shell does before what each target takes of it. */
const DAMAGE = 96;

const add = (state: MissionState, type: UnitType, x: number, y = 5.5, faction: Side = 'blue') =>
  createUnit(state, type, faction, x, y);
const build = (
  state: MissionState,
  type: BuildingType,
  x: number,
  y = 5,
  faction: Faction = 'red',
) => placeBuilding(state, type, faction, x, y, { finished: true });
const order = (unit: Unit, targetId: number): Command => ({
  type: 'attack',
  faction: 'blue',
  unitIds: [unit.id],
  targetId,
});
const lost = (unit: Unit) => VALUES.units[unit.type].health - unit.health;
const landed = (state: MissionState) =>
  state.events.filter((event): event is ShellLanded => event.type === 'shellLanded');
const hasFired = (state: MissionState) => state.events.some(({ type }) => type === 'fired');

/** Runs until a shell lands in the last tick, and returns that event. */
function untilLanded(state: MissionState, limit = 200): ShellLanded {
  for (let i = 0; i < limit; i++) {
    tick(state);
    const [event] = landed(state);
    if (event) return event;
  }
  throw new Error('no shell landed');
}

describe('artillery (REQ-UNT-012)', () => {
  it('is made in the vehicle factory by every faction', () => {
    const state = missionOn(...OPEN);
    expect(PRODUCES.vehicleFactory).toContain('artillery');
    for (const faction of FACTIONS) {
      expect(unitsMadeIn(state, faction, 'vehicleFactory')).toContain('artillery');
    }
  });

  it('reaches farther than every other weapon and farther than it sees (AC-UNT-012.1)', () => {
    const { range } = VALUES.weapons.artillery;
    for (const weapon of WEAPON_TYPES) {
      if (weapon !== 'artillery') expect(VALUES.weapons[weapon].range).toBeLessThan(range);
    }
    expect(range).toBeGreaterThan(VALUES.units.artillery.vision + 1);
  });

  it('is a vehicle that repair bots repair', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const bot = add(state, 'repairBot', 6.5);
    gun.health = 50;
    runTicks(state, 5);
    expect(repairedBy(state, bot)).toBe(gun);
    expect(gun.health).toBeGreaterThan(50);
  });
});

describe('the shortest range (AC-UNT-012.2)', () => {
  it('keeps it from firing at a unit or building that is nearer, by itself', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    add(state, 'harvester', 8.4, 5.5, 'red');
    build(state, 'fuelPlant', 5, 7);
    runTicks(state, 20);
    expect(state.shells).toEqual([]);
  });

  it('lets it fire at one that is just far enough, and prefers that to a nearer one', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    add(state, 'harvester', 7.5, 5.5, 'red');
    const far = add(state, 'harvester', 8.5, 5.5, 'red');
    tick(state);
    expect(gun.targetId).toBe(far.id);
    expect(state.shells).toHaveLength(1);
  });

  it('has it choose anew when a target comes too near while the gun is loading', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const near = add(state, 'mainTank', 9.5, 5.5, 'red');
    near.health = 1e6;
    const far = add(state, 'harvester', 14.5, 5.5, 'red');
    tick(state);
    expect(gun.targetId).toBe(near.id);
    near.x = 8;
    tick(state);
    expect(gun.targetId).toBe(far.id);
  });

  it('has it stay and fire at nobody when ordered to attack one that is too near (AC-UNT-012.3)', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const near = add(state, 'harvester', 7.5, 5.5, 'red');
    add(state, 'harvester', 13.5, 5.5, 'red');
    tick(state, [order(gun, near.id)]);
    runTicks(state, 100);
    expect(state.shells).toEqual([]);
    expect(gun).toMatchObject({ x: 5.5, y: 5.5, targetId: null, travel: null });
    expect(gun.order).toMatchObject({ type: 'attack', targetId: near.id });
    // It fires once the target is far enough.
    near.x = 9;
    tick(state);
    expect(state.shells).toMatchObject([{ targetId: near.id }]);
  });

  it('has it stop to fire, and go on to one that is too far (AC-UNT-012.3)', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 17.5, 5.5, 'red');
    tick(state, [order(gun, target.id)]);
    while (!hasFired(state)) {
      expect(state.tick).toBeLessThan(100);
      tick(state);
    }
    expect(gun.travel).toBeNull();
    expect(target.x - gun.x).toBeGreaterThan(9.8);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [gun.id], x: 30.5, y: 9.5 }]);
    runTicks(state, LOADING);
    expect(gun.travel).not.toBeNull();
    expect(hasFired(state)).toBe(false);
  });
});

describe('firing at what others see (AC-UNT-012.1)', () => {
  it('is only possible with somebody nearer to the target', () => {
    const state = coveredMissionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 14.5, 5.5, 'red');
    runTicks(state, 10);
    expect(state.shells).toEqual([]);
    add(state, 'scoutVehicle', 8.5, 10.5);
    runTicks(state, 2);
    expect(state.shells).toMatchObject([{ targetId: target.id }]);
  });

  it('ends when nobody sees the target any more, and so does an order on a unit', () => {
    const state = coveredMissionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const scout = add(state, 'scoutVehicle', 8.5, 10.5);
    const target = add(state, 'harvester', 14.5, 5.5, 'red');
    tick(state);
    tick(state, [order(gun, target.id)]);
    expect(gun.targetId).toBe(target.id);
    scout.health = 0;
    runTicks(state, 3);
    expect(canSee(state, 'blue', target)).toBe(false);
    expect(gun).toMatchObject({ targetId: null, order: null });
  });

  it('waits in range of a remembered building without firing, until somebody sees it again', () => {
    const state = coveredMissionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const scout = add(state, 'scoutVehicle', 8.5, 10.5);
    const turret = build(state, 'gunTurret', 17);
    tick(state);
    tick(state, [order(gun, turret.id)]);
    scout.health = 0;
    runTicks(state, 200);
    expect(canSee(state, 'blue', turret)).toBe(false);
    expect(gun.order).toMatchObject({ type: 'attack', targetId: turret.id });
    expect(turret.x - gun.x).toBeGreaterThan(9.8);
    expect(turret.x - gun.x).toBeLessThanOrEqual(10);
    expect(gun.travel).toBeNull();
    expect(state.shells).toEqual([]);
    expect(turret.health).toBe(VALUES.buildings.gunTurret.health);
    add(state, 'scoutVehicle', 9.5, 10.5);
    runTicks(state, 2);
    expect(state.shells).toMatchObject([{ targetId: turret.id }]);
  });
});

describe('a building that is destroyed while nobody sees it', () => {
  it('has artillery drop its order once somebody sees that it is gone, and not drive there', () => {
    const state = coveredMissionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const scout = add(state, 'scoutVehicle', 6.5, 5.5);
    const turret = build(state, 'gunTurret', 14);
    turret.health = 100;
    tick(state);
    tick(state, [order(gun, turret.id)]);
    scout.health = 0;
    runTicks(state, 2 * FLIGHT);
    expect(state.buildings).not.toContain(turret);
    expect(gun.order).toMatchObject({ type: 'attack', targetId: turret.id });
    add(state, 'scoutVehicle', 6.5, 5.5);
    runTicks(state, 40);
    expect(gun).toMatchObject({ order: null, travel: null });
    expect(gun.x).toBeCloseTo(5.5, 0);
  });
});

describe('a shell (AC-UNT-012.4)', () => {
  it('lands a second after the shot, and does its damage only then', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 12.5, 5.5, 'red');
    tick(state);
    expect(hasFired(state)).toBe(true);
    runTicks(state, FLIGHT - 1);
    expect(lost(target)).toBe(0);
    expect(state.shells).toHaveLength(1);
    tick(state);
    expect(landed(state)).toMatchObject([{ x: 12.5, y: 5.5, hitIds: [target.id] }]);
    expect(lost(target)).toBe(DAMAGE * 0.5);
    expect(state.shells).toEqual([]);
  });

  it('fires every 4 seconds', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    add(state, 'harvester', 12.5, 5.5, 'red');
    const ticks: number[] = [];
    for (let i = 0; i < 2 * LOADING + 1; i++) {
      tick(state);
      if (hasFired(state)) ticks.push(state.tick);
    }
    expect(ticks).toEqual([1, 1 + LOADING, 1 + 2 * LOADING]);
  });

  it('hits every enemy within its distance, each by its own kind, and nobody of its own side', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 12.5, 5.5, 'red');
    tick(state, [order(gun, target.id)]);
    const infantry = add(state, 'rocketInfantry', 12.5, 6.7, 'red');
    const other = add(state, 'scoutVehicle', 13.4, 5.5, 'green');
    const own = add(state, 'mobileCamp', 11.4, 5.5);
    const outside = add(state, 'harvester', 12.5, 4.1, 'red');
    const tower = build(state, 'fuelPlant', 13, 6);
    const ownWall = build(state, 'wall', 11, 5, 'blue');
    // Placed so that they stay where they are, as nothing ticks but the shell.
    state.tick = (state.shells[0]?.landTick ?? 0) - 1;
    for (const unit of [infantry, other, own, outside]) unit.nextShotTick = Infinity;
    tick(state);
    const [event] = landed(state);
    expect(event?.hitIds).toContain(target.id);
    expect(event?.hitIds).toContain(infantry.id);
    expect(lost(infantry)).toBe(DAMAGE * 0.75);
    expect(event?.hitIds).toContain(other.id);
    expect(event?.hitIds).toContain(tower.id);
    expect(lost(other)).toBe(DAMAGE * 0.75);
    expect(VALUES.buildings.fuelPlant.health - tower.health).toBe(DAMAGE * 1.5);
    expect(lost(own)).toBe(0);
    expect(event?.hitIds).not.toContain(own.id);
    expect(event?.hitIds).not.toContain(ownWall.id);
    expect(ownWall.health).toBe(VALUES.buildings.wall.health);
    expect(event?.hitIds).not.toContain(outside.id);
  });

  it('misses who has moved on', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const target = add(state, 'rifleInfantry', 12.5, 5.5, 'red');
    tick(state);
    tick(state, [{ type: 'move', faction: 'red', unitIds: [target.id], x: 12.5, y: 10.5 }]);
    expect(untilLanded(state)).toMatchObject({ x: 12.5, y: 5.5, hitIds: [] });
    expect(lost(target)).toBe(0);
  });

  it('lands also when its vehicle is gone', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 12.5, 5.5, 'red');
    tick(state);
    gun.health = 0;
    expect(untilLanded(state)).toMatchObject({ shooterId: gun.id, hitIds: [target.id] });
    expect(state.units).not.toContain(gun);
  });

  it('lets whoever it destroys fire in the same tick', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const target = add(state, 'rocketInfantry', 12.5, 5.5, 'red');
    const victim = add(state, 'harvester', 12.5, 8.5);
    target.health = 1;
    target.nextShotTick = 1 + FLIGHT;
    runTicks(state, 1 + FLIGHT);
    expect(state.units).not.toContain(target);
    expect(lost(victim)).toBeGreaterThan(0);
  });

  it('spares a calm slab that it wasn’t fired at, and a building that the mission spares', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    // A building, because a unit so near would provoke the slab.
    const target = build(state, 'wall', 12);
    const slab = add(state, 'slab', 12.5, 6.7, 'wildlife');
    const tower = build(state, 'broadcastTower', 13, 3);
    state.spared = ['broadcastTower'];
    tick(state, [order(gun, target.id)]);
    expect(untilLanded(state).hitIds).toEqual([target.id]);
    expect(lost(slab)).toBe(0);
    expect(tower.health).toBe(VALUES.buildings.broadcastTower.health);
    state.spared = [];
    expect(untilLanded(state).hitIds).toEqual([target.id, tower.id]);
  });

  it('hits a calm slab that it was fired at, which goes for the vehicle', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const slab = add(state, 'slab', 12.5, 5.5, 'wildlife');
    tick(state, [order(gun, slab.id)]);
    runTicks(state, FLIGHT - 1);
    expect(slab.grazing?.mood).toBe('calm');
    expect(untilLanded(state).hitIds).toEqual([slab.id]);
    expect(slab.grazing).toMatchObject({ mood: 'provoked', targetId: gun.id });
  });

  it('has guards go for the vehicle once it lands, also when it only hit one beside its target', () => {
    const state = missionOn(...OPEN);
    const place = { x: 20.5, y: 5.5 };
    const group = addGuardGroup(state, 'camp', place, { alertRange: 2, chaseLimit: 30 });
    const gun = add(state, 'artillery', 11.5);
    const target = add(state, 'harvester', 20.5, 5.5, 'red');
    const guard = addGuard(state, group, 'mainTank', 20.5, 6.5);
    tick(state, [order(gun, target.id)]);
    runTicks(state, FLIGHT - 1);
    expect(guard.order).toBeNull();
    expect(untilLanded(state).hitIds).toContain(guard.id);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: gun.id });
  });

  it('raises an alert for what it hits, and only when it lands', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const target = add(state, 'harvester', 12.5, 5.5, 'red');
    const alerts = () => state.events.filter(({ type }) => type === 'underAttack');
    tick(state);
    expect(alerts()).toEqual([]);
    untilLanded(state);
    expect(alerts()).toMatchObject([{ kind: 'unit', id: target.id }]);
  });

  it('does to a deployed mech what it does to a building, and less to one that walks (AC-UNT-012.5)', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const deployed = add(state, 'mech', 13.5, 5.5, 'red');
    expect(standDeployed(state, deployed)).toBe(true);
    const walking = add(state, 'mech', 13.5, 6.5, 'red');
    const plant = build(state, 'fuelPlant', 13, 3);
    const event = untilLanded(state);
    expect(event.hitIds).toEqual(expect.arrayContaining([deployed.id, walking.id, plant.id]));
    expect(lost(deployed)).toBe(144);
    expect(VALUES.buildings.fuelPlant.health - plant.health).toBe(144);
    expect(lost(walking)).toBe(48);
  });

  it('is fired at a deployed mech rather than at a nearer one that walks (AC-UNT-012.5)', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    add(state, 'mech', 11.5, 5.5, 'red');
    const deployed = add(state, 'mech', 14.5, 5.5, 'red');
    standDeployed(state, deployed);
    tick(state);
    expect(gun.targetId).toBe(deployed.id);
  });

  it('raises an alert for a building that it hits', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    const plant = build(state, 'fuelPlant', 12);
    untilLanded(state);
    const alerts = state.events.filter(({ type }) => type === 'underAttack');
    expect(alerts).toMatchObject([{ kind: 'building', id: plant.id }]);
  });

  it('has a pack turn on the vehicle once it lands', () => {
    const state = missionOn(...OPEN);
    state.map.nests.push({ x: 14, y: 5 });
    const gun = add(state, 'artillery', 5.5);
    const pack = sendPack(state, { x: 14, y: 5 }, 4);
    // Too tough to fall, and held where they are.
    for (const unit of state.units) if (unit.type === 'nipper') unit.health = 1e6;
    tick(state);
    const [shell] = state.shells;
    if (!shell) throw new Error('no shell');
    const nipper = state.units.find(({ id }) => id === shell.targetId) as Unit;
    while (state.tick < shell.landTick - 1) tick(state);
    expect(pack.attacker).toBeNull();
    shell.x = nipper.x;
    shell.y = nipper.y;
    tick(state);
    expect(pack.attacker).toEqual({ id: gun.id, tick: state.tick });
  });

  it('is as strong as a broadcast tower made it when it was fired', () => {
    const state = missionOn(...OPEN);
    createUnit(state, 'artillery', 'red', 5.5, 5.5);
    const tower = build(state, 'broadcastTower', 5, 8);
    build(state, 'fuelPlant', 1, 8);
    const target = add(state, 'harvester', 12.5);
    tick(state);
    state.buildings = state.buildings.filter((one) => one !== tower);
    untilLanded(state);
    expect(lost(target)).toBeCloseTo(DAMAGE * 0.5 * VALUES.broadcastTower.damageFactor);
  });

  it('is plain data, so that a copy of the mission goes on the same', () => {
    const state = missionOn(...OPEN);
    add(state, 'artillery', 5.5);
    add(state, 'harvester', 12.5, 5.5, 'red');
    runTicks(state, 5);
    const copy = JSON.parse(JSON.stringify(state)) as MissionState;
    runTicks(state, 100);
    runTicks(copy, 100);
    expect(copy).toEqual(state);
  });
});

describe('what artillery is for', () => {
  it('destroys a gun turret that a scout vehicle sees, without being hit (AC-UNT-012.7)', () => {
    const state = coveredMissionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    const scout = add(state, 'scoutVehicle', 7.5, 4.5);
    const turret = build(state, 'gunTurret', 15);
    build(state, 'fuelPlant', 20);
    for (let i = 0; i < 400 && state.buildings.includes(turret); i++) tick(state);
    expect(state.buildings).not.toContain(turret);
    expect([gun, scout].map(lost)).toEqual([0, 0]);
  });

  it('prefers what it does most damage to, and counts only its target (AC-UNT-012.8)', () => {
    const state = missionOn(...OPEN);
    const gun = add(state, 'artillery', 5.5);
    for (const y of [5.5, 6.5, 7.5]) add(state, 'mainTank', 9.5, y, 'red');
    const infantry = add(state, 'rifleInfantry', 14.5, 2.5, 'red');
    tick(state);
    expect(gun.targetId).toBe(infantry.id);
  });

  it('follows the range that the debug tools set', () => {
    const state = missionOn(...OPEN);
    state.ranges.artillery = 5;
    add(state, 'artillery', 5.5);
    add(state, 'harvester', 12.5, 5.5, 'red');
    runTicks(state, 5);
    expect(rangeOf(state, 'artillery')).toBe(5);
    expect(state.shells).toEqual([]);
  });
});
