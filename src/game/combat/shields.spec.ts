import { beforeEach, describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { PRODUCES, unitsMadeIn } from '../buildings/production';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import { isOvercharged } from '../economy/overcharge';
import type { MissionEvent } from '../events';
import type { Faction, Side } from '../faction';
import { type MissionState, tick } from '../mission';
import { canMakeOf, SCENARIOS } from '../scenarios/scenario';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { standDeployed } from '../units/mech';
import { createUnit, startTravel, type Unit } from '../units/unit';
import { type BuildingType, type UnitType, VALUES, type WeaponType } from '../values';
import { sendPack } from '../wildlife/packs';
import { orderAttack } from './attack';
import { damagePerShot, targetKindOf } from './damage';
import { fireShell } from './shells';
import { isDark, type Shield } from './shields';
import { shellOf } from './weapons';

const { strength: FULL, reach, rest, strengthPerSecond, dark, overchargedShare } = VALUES.shields;
const REST = secondsToTicks(rest);
const DARK = secondsToTicks(dark);
const LENGTH = secondsToTicks(VALUES.overcharge.length);
const SHOT_TICKS = secondsToTicks(VALUES.weapons.mainTank.timeBetweenShots);
/** What one shot of a main tank takes from a heavy unit. */
const SHOT = 30;

/** 40 by 30 tiles of open ground with a nest. */
const OPEN = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 40 }, (_, x) => {
    if (y === 0 && x === 0) return 'B';
    if (y === 29 && x === 39) return 'R';
    return x === 20 && y === 20 ? 'n' : '.';
  }).join(''),
);

let state: MissionState;
beforeEach(() => {
  state = missionOn(...OPEN);
  // Only the flares that a test asks for.
  state.randomFlares = false;
  state.flare = null;
});

const add = (type: UnitType, x: number, y = 10.5, side: Side = 'blue'): Unit =>
  createUnit(state, type, side, x, y);
const build = (type: BuildingType, x: number, y: number, faction: Faction = 'blue'): Building =>
  placeBuilding(state, type, faction, x, y, { finished: true });

/** A carrier, with less strength than it can have if asked for. */
function carrierAt(x: number, y = 10.5, strength = FULL, side: Side = 'blue'): Unit {
  const carrier = add('shieldCarrier', x, y, side);
  shieldOf(carrier).strength = strength;
  return carrier;
}

function shieldOf({ shield }: Unit): Shield {
  if (!shield) throw new Error('it has no shield');
  return shield;
}
const strengthOf = (carrier: Unit) => shieldOf(carrier).strength;
const isDown = (carrier: Unit) => isDark(shieldOf(carrier));

/** A tank that fires at a target from now on, 4 tiles to its right. */
function shooterAt(target: Unit, side: Faction = 'red'): Unit {
  const shooter = add('mainTank', target.x + 4, target.y, side);
  orderAttack(state, shooter, target);
  return shooter;
}
const remove = (unit: Unit) => state.units.splice(state.units.indexOf(unit), 1);

/** One shot of a tank at a target in the next tick, and nothing after it. */
function shootOnce(target: Unit): void {
  const shooter = shooterAt(target);
  tick(state);
  remove(shooter);
}

const lost = (unit: Unit) => VALUES.units[unit.type].health - unit.health;
const damageOf = (weapon: WeaponType, side: Side, target: Unit) =>
  damagePerShot(state, weapon, side, targetKindOf(target.type));

/** Puts a unit elsewhere, and makes that the place it keeps to. */
const putAt = (unit: Unit, x: number, y = unit.y) =>
  Object.assign(unit, { x, y, prevX: x, prevY: y, hold: { x, y } });

/** Runs ticks and gives all events of some types in them. */
function eventsOver(ticks: number, ...types: MissionEvent['type'][]): MissionEvent[] {
  const events: MissionEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    tick(state);
    events.push(...state.events.filter(({ type }) => types.includes(type)));
  }
  return events;
}

/** The command that starts an overcharge from a full bank, which stands far from everything. */
function overcharge(faction: Faction = 'blue'): Command {
  const bank = build('capacitorBank', 2, faction === 'blue' ? 24 : 20, faction);
  bank.charge = VALUES.overcharge.capacity;
  return { type: 'overcharge', faction, buildingId: bank.id };
}

function flareNow(): void {
  state.flare = {
    startTick: state.tick + 1,
    endTick: state.tick + 1 + secondsToTicks(VALUES.flares.length),
    told: true,
    strength: 'ordinary',
  };
}

describe('the shield carrier (AC-UNT-017.1, AC-UNT-001.1)', () => {
  it('is made in the vehicle factory by blue only', () => {
    expect(PRODUCES.vehicleFactory).toContain('shieldCarrier');
    expect(unitsMadeIn(state, 'blue', 'vehicleFactory')).toContain('shieldCarrier');
    expect(unitsMadeIn(state, 'red', 'vehicleFactory')).not.toContain('shieldCarrier');
    expect(unitsMadeIn(state, 'green', 'vehicleFactory')).not.toContain('shieldCarrier');
  });

  it('is offered in the practice battle, and from mission 7 on, whichever that is', () => {
    const offeredIn = (missionNumber: number | null) =>
      Object.values(SCENARIOS)
        .filter((scenario) =>
          (canMakeOf(scenario, missionNumber)?.units ?? Object.values(PRODUCES).flat()).includes(
            'shieldCarrier',
          ),
        )
        .map(({ name }) => name);
    for (const number of [null, 1, 6]) expect(offeredIn(number)).toEqual(['test-mission']);
    for (const number of [7, 8]) {
      expect(offeredIn(number)).toEqual(
        expect.arrayContaining(['test-mission', 'hostileTakeover', 'runOnTheBank']),
      );
    }
  });

  it('starts with a full shield, which no other unit has', () => {
    const carrier = add('shieldCarrier', 5.5);
    expect(strengthOf(carrier)).toBe(FULL);
    expect(isDown(carrier)).toBe(false);
    expect(add('mainTank', 8.5).shield).toBeUndefined();
  });

  it('has a shield that is plain data (A-1.13)', () => {
    const carrier = carrierAt(10.5);
    shootOnce(carrier);
    expect(JSON.parse(JSON.stringify(shieldOf(carrier)))).toEqual(shieldOf(carrier));
  });

  it('gets more health from tougher vehicles, and no stronger shield', () => {
    state.bonuses = ['tougherVehicles'];
    const carrier = add('shieldCarrier', 5.5);
    expect(carrier.health).toBeGreaterThan(VALUES.units.shieldCarrier.health);
    expect(strengthOf(carrier)).toBe(FULL);
    shootOnce(carrier);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });
});

describe('what a shield stops (AC-UNT-017.2, 017.3)', () => {
  it('a shot at a unit that it covers', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    shootOnce(target);
    expect(damageOf('mainTank', 'red', target)).toBe(SHOT);
    expect(lost(target)).toBe(0);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
    expect(lost(carrier)).toBe(0);
  });

  it('a shot at the carrier itself', () => {
    const carrier = carrierAt(10.5);
    shootOnce(carrier);
    expect(lost(carrier)).toBe(0);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });

  it('a bite', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    const nipper = add('nipper', 13.4, 10.5, 'wildlife');
    tick(state);
    expect(nipper.targetId).toBe(target.id);
    expect(lost(target)).toBe(0);
    expect(strengthOf(carrier)).toBeCloseTo(FULL - damageOf('nipper', 'wildlife', target));
  });

  it('a shell, once for each unit that it hits', () => {
    const carrier = carrierAt(10.5);
    const near = [add('harvester', 12.5, 10), add('scoutVehicle', 12.5, 11)];
    const gun = add('artillery', 25.5, 10.5, 'red');
    const shell = shellOf('artillery');
    const [aimedAt] = near;
    if (!shell || !aimedAt) throw new Error('nothing to fire');
    fireShell(state, gun, 'artillery', shell, aimedAt.id, { x: 12.5, y: 10.5 }, 1);
    const landed = eventsOver(secondsToTicks(shell.flightTime), 'shellLanded');
    expect(landed).toEqual([expect.objectContaining({ hitIds: near.map(({ id }) => id) })]);
    expect(near.map(lost)).toEqual([0, 0]);
    const all = near.reduce((sum, unit) => sum + damageOf('artillery', 'red', unit), 0);
    expect(strengthOf(carrier)).toBeCloseTo(FULL - all);
  });

  it('a shot of a gun turret', () => {
    build('fuelPlant', 30, 2, 'red');
    build('gunTurret', 16, 10, 'red');
    const carrier = carrierAt(8.5);
    const target = add('harvester', 11.5);
    tick(state);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'fired', weapon: 'gunTurret', targetId: target.id }),
    );
    expect(lost(target)).toBe(0);
    expect(strengthOf(carrier)).toBeCloseTo(FULL - damageOf('gunTurret', 'red', target));
  });

  it('a shot at a deployed mech, which is a unit', () => {
    const carrier = carrierAt(10.5);
    const mech = add('mech', 12.5);
    expect(standDeployed(state, mech)).toBe(true);
    shootOnce(mech);
    expect(lost(mech)).toBe(0);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });

  it('only what it has left of a larger hit: the rest hits the unit', () => {
    const carrier = carrierAt(10.5, 10.5, 12);
    const target = add('harvester', 12.5);
    shootOnce(target);
    expect(lost(target)).toBe(SHOT - 12);
    expect(strengthOf(carrier)).toBe(0);
    expect(isDown(carrier)).toBe(true);
  });

  it('all of a hit that is exactly what it has left, which uses it up', () => {
    const carrier = carrierAt(10.5, 10.5, SHOT);
    const target = add('harvester', 12.5);
    shootOnce(target);
    expect(lost(target)).toBe(0);
    expect(isDown(carrier)).toBe(true);
  });

  it('nothing beyond its reach, which is measured from middle to middle', () => {
    const carrier = carrierAt(10.5);
    const inside = add('harvester', 10.5 + reach);
    const outside = add('harvester', 10.5, 10.5 + reach + 0.01);
    shootOnce(inside);
    expect(lost(inside)).toBe(0);
    shootOnce(outside);
    expect(lost(outside)).toBe(SHOT);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });

  it('nothing for a unit that has left its reach, and again once the carrier follows', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    putAt(target, 14.5);
    shootOnce(target);
    expect(lost(target)).toBe(SHOT);
    putAt(carrier, 12.5);
    shootOnce(target);
    expect(lost(target)).toBe(SHOT);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });

  it('hits while the carrier moves too, from where it is in that tick', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 14.5);
    startTravel(carrier, 12.5, 10.5);
    while (Math.hypot(carrier.x - target.x, carrier.y - target.y) > reach) tick(state);
    expect(carrier.travel).not.toBeNull();
    shootOnce(target);
    expect(lost(target)).toBe(0);
  });

  it('nothing for a building', () => {
    const carrier = carrierAt(10.5);
    const plant = build('fuelPlant', 11, 11);
    const { health } = plant;
    const shooter = add('mainTank', 15.5, 12, 'red');
    orderAttack(state, shooter, plant);
    tick(state);
    expect(plant.health).toBeLessThan(health);
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('nothing for a unit of another side', () => {
    const carrier = carrierAt(10.5, 10.5, FULL, 'red');
    const target = add('harvester', 11.5);
    const shooter = shooterAt(target, 'green');
    tick(state);
    remove(shooter);
    expect(lost(target)).toBe(SHOT);
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('no damage of a flare', () => {
    state.flaresHurtUnits = true;
    const carrier = carrierAt(10.5);
    const scout = add('scoutVehicle', 12.5);
    flareNow();
    runTicks(state, TICK_RATE);
    expect(lost(scout)).toBeCloseTo(VALUES.flares.damagePerSecond, 1);
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('no damage of a capacitor bank that explodes', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    const bank = build('capacitorBank', 11, 11);
    bank.charge = VALUES.overcharge.capacity;
    bank.health = 0;
    tick(state);
    expect(lost(target)).toBe(VALUES.overcharge.explosion.damage);
    expect(lost(carrier)).toBe(VALUES.overcharge.explosion.damage);
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('nothing once its carrier is gone', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    carrier.health = 0;
    tick(state);
    expect(state.units).not.toContain(carrier);
    shootOnce(target);
    expect(lost(target)).toBe(SHOT);
  });

  it('nothing of a shell that lands in the tick in which its carrier falls', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    const gun = add('artillery', 25.5, 10.5, 'red');
    const shell = shellOf('artillery');
    if (!shell) throw new Error('nothing to fire');
    fireShell(state, gun, 'artillery', shell, target.id, target, 1);
    runTicks(state, secondsToTicks(shell.flightTime) - 1);
    carrier.health = 0;
    tick(state);
    expect(lost(target)).toBeCloseTo(damageOf('artillery', 'red', target));
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('nothing more once its carrier has fallen to a shot of the same tick', () => {
    // The stronger shield takes the first shot, and what it doesn't stop fells the other carrier.
    const falling = carrierAt(10.5, 10.5, 5);
    falling.health = 1;
    const other = carrierAt(10.5, 12.5, 6);
    const target = add('harvester', 8.5);
    shooterAt(falling);
    shooterAt(target);
    tick(state);
    expect(falling.health).toBe(0);
    expect(isDown(other)).toBe(true);
    expect(strengthOf(falling)).toBe(5);
    expect(lost(target)).toBe(SHOT);
  });

  it('no shot at a unit that has fallen to another in the same tick', () => {
    const carrier = carrierAt(10.5, 10.5, 5);
    const other = carrierAt(12.5, 12.5, 6);
    const target = add('scoutVehicle', 12.5);
    target.health = 1;
    shooterAt(target);
    shooterAt(target);
    tick(state);
    expect(target.health).toBe(0);
    expect(isDown(other)).toBe(true);
    expect(strengthOf(carrier)).toBe(5);
  });

  it('the hits of the units made first, where a tick has more than it can stop (D-59.9)', () => {
    const carrier = carrierAt(10.5, 10.5, SHOT);
    const targets = [add('harvester', 12.5, 9.5), add('harvester', 12.5, 11.5)];
    for (const target of targets) shooterAt(target);
    tick(state);
    expect(targets.map(lost)).toEqual([0, SHOT]);
    expect(isDown(carrier)).toBe(true);
  });

  it('says where a hit was stopped, and nothing where none was', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    const alone = add('harvester', 12.5, 20.5);
    shootOnce(target);
    expect(state.events.filter(({ type }) => type === 'shieldHit')).toEqual([
      {
        type: 'shieldHit',
        carrierId: carrier.id,
        targetId: target.id,
        faction: 'blue',
        x: target.x,
        y: target.y,
      },
    ]);
    shootOnce(alone);
    expect(state.events.filter(({ type }) => type === 'shieldHit')).toEqual([]);
  });
});

// Turned round, the units are the same but in the opposite order in the state.
describe.each([false, true])('several shields, turned round: %s (AC-UNT-017.6)', (turned) => {
  const start = () => {
    if (turned) state.units.reverse();
  };

  it('has the stronger one take the hit, whichever is nearer', () => {
    const weak = carrierAt(11.5, 10.5, 100);
    const strong = carrierAt(9.5, 10.5, 101);
    const target = add('harvester', 12.5);
    start();
    shootOnce(target);
    expect([strengthOf(weak), strengthOf(strong)]).toEqual([100, 101 - SHOT]);
    expect(lost(target)).toBe(0);
  });

  it('has the other one take the next hit once it is the stronger', () => {
    const one = carrierAt(11.5, 10.5, 100);
    const other = carrierAt(9.5, 10.5, 110);
    const target = add('harvester', 12.5);
    shooterAt(target);
    start();
    runTicks(state, 1 + SHOT_TICKS);
    expect([strengthOf(one), strengthOf(other)]).toEqual([100 - SHOT, 110 - SHOT]);
  });

  it('has the one that was made first take it, if both are as strong', () => {
    const first = carrierAt(9.5, 10.5, 100);
    const second = carrierAt(11.5, 10.5, 100);
    const target = add('harvester', 12.5);
    start();
    shootOnce(target);
    expect([strengthOf(first), strengthOf(second)]).toEqual([100 - SHOT, 100]);
  });

  it('has the rest of a larger hit go to the unit, and not to the other shield', () => {
    const weak = carrierAt(9.5, 10.5, 10);
    const strong = carrierAt(11.5, 10.5, 20);
    const target = add('harvester', 12.5);
    start();
    shootOnce(target);
    expect(lost(target)).toBe(SHOT - 20);
    expect(isDown(strong)).toBe(true);
    expect(strengthOf(weak)).toBe(10);
  });

  it('does not ask one that is out of reach or dark', () => {
    const broken = carrierAt(12.5, 12.5, 1);
    shootOnce(broken);
    expect(isDown(broken)).toBe(true);
    const far = carrierAt(12.5, 14.5);
    const weak = carrierAt(11.5, 10.5, 100);
    const target = add('harvester', 13.5);
    start();
    shootOnce(target);
    expect(strengthOf(weak)).toBe(100 - SHOT);
    expect(strengthOf(far)).toBe(FULL);
  });
});

describe('getting strength back (AC-UNT-017.4)', () => {
  it('starts when nothing has hit it for a while, bit by bit, up to full strength', () => {
    const carrier = carrierAt(10.5, 10.5, FULL - 2);
    shootOnce(carrier);
    const after = FULL - 2 - SHOT;
    runTicks(state, REST - 1);
    expect(strengthOf(carrier)).toBe(after);
    tick(state);
    expect(strengthOf(carrier)).toBeCloseTo(after + strengthPerSecond / TICK_RATE);
    runTicks(state, TICK_RATE - 1);
    expect(strengthOf(carrier)).toBeCloseTo(after + strengthPerSecond);
    runTicks(state, 5 * TICK_RATE);
    expect(strengthOf(carrier)).toBe(FULL);
  });

  it('waits anew after every hit that it takes', () => {
    const carrier = carrierAt(10.5, 10.5, 200);
    shootOnce(carrier);
    runTicks(state, REST - 1);
    shootOnce(carrier);
    // That hit came after what it got back in the same tick.
    const after = strengthOf(carrier);
    runTicks(state, REST - 1);
    expect(strengthOf(carrier)).toBe(after);
    tick(state);
    expect(strengthOf(carrier)).toBeGreaterThan(after);
  });
});

describe('going dark (AC-UNT-017.4)', () => {
  it('covers nobody, and comes back at full strength after its time', () => {
    const carrier = carrierAt(10.5, 10.5, 1);
    const target = add('harvester', 12.5);
    shootOnce(target);
    const before = lost(target);
    expect(isDown(carrier)).toBe(true);
    runTicks(state, DARK - 2);
    expect(strengthOf(carrier)).toBe(0);
    // The last tick in which it is dark.
    shootOnce(target);
    expect(lost(target)).toBe(before + SHOT);
    expect(isDown(carrier)).toBe(true);
    // It is back before the shots of the next one.
    shootOnce(target);
    expect(isDown(carrier)).toBe(false);
    expect(lost(target)).toBe(before + SHOT);
    expect(strengthOf(carrier)).toBe(FULL - SHOT);
  });

  it('is told once, and so is coming back', () => {
    const carrier = carrierAt(10.5, 10.5, 1);
    const { id, x, y } = carrier;
    shooterAt(carrier);
    expect(eventsOver(2 * SHOT_TICKS, 'shieldDown', 'shieldUp')).toEqual([
      { type: 'shieldDown', id, faction: 'blue', x, y },
    ]);
    state.units = [carrier];
    expect(eventsOver(2 * DARK, 'shieldDown', 'shieldUp')).toEqual([
      { type: 'shieldUp', id, faction: 'blue', x, y },
    ]);
  });
});

describe('a shield during an overcharge (AC-UNT-017.5)', () => {
  it('is back at full strength at once, also a dark one, which is told', () => {
    const weak = carrierAt(10.5, 10.5, 5);
    const broken = carrierAt(20.5, 10.5, 1);
    shootOnce(broken);
    expect(isDown(broken)).toBe(true);
    tick(state, [overcharge()]);
    expect([weak, broken].map(strengthOf)).toEqual([FULL, FULL]);
    expect(isDown(broken)).toBe(false);
    expect(state.events.filter(({ type }) => type === 'shieldUp')).toEqual([
      expect.objectContaining({ id: broken.id }),
    ]);
  });

  it('loses half of each hit, from the first tick on', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    const shooter = shooterAt(target);
    tick(state, [overcharge()]);
    remove(shooter);
    expect(lost(target)).toBe(0);
    expect(strengthOf(carrier)).toBe(FULL - SHOT * overchargedShare);
  });

  it('stops twice what it has left of a larger hit', () => {
    const carrier = carrierAt(10.5);
    const target = add('harvester', 12.5);
    tick(state, [overcharge()]);
    shieldOf(carrier).strength = 10;
    shootOnce(target);
    expect(lost(target)).toBe(SHOT - 10 / overchargedShare);
    expect(isDown(carrier)).toBe(true);
  });

  it('goes dark in the tick in which the overcharge ends, and is back after its time', () => {
    const carriers = [carrierAt(10.5), carrierAt(20.5)];
    tick(state, [overcharge()]);
    runTicks(state, LENGTH - 1);
    expect(isOvercharged(state, 'blue')).toBe(true);
    expect(carriers.map(isDown)).toEqual([false, false]);
    tick(state);
    expect(isOvercharged(state, 'blue')).toBe(false);
    expect(carriers.map(isDown)).toEqual([true, true]);
    expect(state.events.filter(({ type }) => type === 'shieldDown')).toHaveLength(2);
    runTicks(state, DARK - 1);
    expect(carriers.map(isDown)).toEqual([true, true]);
    tick(state);
    expect(carriers.map(isDown)).toEqual([false, false]);
    expect(carriers.map(strengthOf)).toEqual([FULL, FULL]);
  });

  it('goes dark in the tick in which a flare makes a blackout of it', () => {
    const carrier = carrierAt(10.5);
    tick(state, [overcharge()]);
    runTicks(state, 10);
    flareNow();
    tick(state);
    expect(isDown(carrier)).toBe(true);
    runTicks(state, DARK - 1);
    expect(isDown(carrier)).toBe(true);
    tick(state);
    expect(isDown(carrier)).toBe(false);
  });

  it('that is used up during it stays dark, and for as long after it as the others', () => {
    const carrier = carrierAt(10.5);
    const other = carrierAt(20.5);
    tick(state, [overcharge()]);
    runTicks(state, LENGTH - 10);
    shieldOf(carrier).strength = 1;
    shootOnce(carrier);
    expect(isDown(carrier)).toBe(true);
    // It is dark already, so that is told only of the other one.
    const told = eventsOver(20, 'shieldDown');
    expect(told).toEqual([expect.objectContaining({ id: other.id })]);
    while (isDown(other)) {
      expect(isDown(carrier)).toBe(true);
      tick(state);
    }
    expect(isDown(carrier)).toBe(false);
  });

  it('is the same for a carrier that comes out of the factory during it', () => {
    build('fuelPlant', 30, 2);
    const factory = build('vehicleFactory', 25, 20);
    factory.production = {
      queue: ['shieldCarrier'],
      progress: secondsToTicks(VALUES.units.shieldCarrier.buildTime) - 20,
      rally: null,
    };
    tick(state, [overcharge()]);
    runTicks(state, 30);
    const carrier = state.units.find(({ type }) => type === 'shieldCarrier');
    if (!carrier) throw new Error('it was not made');
    expect(strengthOf(carrier)).toBe(FULL);
    shootOnce(carrier);
    expect(strengthOf(carrier)).toBe(FULL - SHOT * overchargedShare);
    runTicks(state, LENGTH - 32);
    expect(isDown(carrier)).toBe(false);
    tick(state);
    expect(isDown(carrier)).toBe(true);
  });

  it('lasts as long as research makes it', () => {
    state.bonuses = ['longerOvercharge'];
    const carrier = carrierAt(10.5);
    const longer = secondsToTicks(VALUES.overcharge.length * VALUES.bonuses.longerOvercharge);
    expect(longer).toBeGreaterThan(LENGTH);
    tick(state, [overcharge()]);
    runTicks(state, longer - 1);
    expect(isDown(carrier)).toBe(false);
    tick(state);
    expect(isDown(carrier)).toBe(true);
  });

  it('is only that of the side that started it', () => {
    const carrier = carrierAt(10.5, 10.5, 100, 'red');
    tick(state, [overcharge()]);
    expect(strengthOf(carrier)).toBe(100);
    shieldOf(carrier).strength = FULL;
    runTicks(state, LENGTH);
    expect(isDown(carrier)).toBe(false);
  });
});

// Only blue makes carriers, so a carrier of another side stands for any that comes later.
describe('a hit that a shield stops still counts as an attack (AC-UNT-017.7)', () => {
  it('for alerts', () => {
    carrierAt(10.5);
    const target = add('harvester', 12.5);
    shootOnce(target);
    expect(lost(target)).toBe(0);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'underAttack', kind: 'unit', id: target.id }),
    );
  });

  it('for guards', () => {
    const { alertRange } = VALUES.guards;
    const group = addGuardGroup(state, 'camp', { x: 30.5, y: 10.5 });
    const guard = addGuard(state, group, 'rifleInfantry', 28.5, 10.5);
    const carrier = carrierAt(28.5, 11.5, FULL, 'red');
    // Beyond what alerts them by itself.
    const shooter = add('rocketInfantry', 30.5 - alertRange - 0.5);
    putAt(guard, shooter.x + VALUES.weapons.rocketInfantry.range - 0.1);
    putAt(carrier, guard.x);
    orderAttack(state, shooter, guard);
    tick(state);
    expect(shooter.targetId).toBe(guard.id);
    expect(strengthOf(carrier)).toBeLessThan(FULL);
    expect(lost(guard)).toBe(0);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: shooter.id });
  });

  it('for slabs', () => {
    const slab = add('slab', 25.5, 10.5, 'wildlife');
    carrierAt(25.5, 12.5, FULL, 'wildlife');
    const shooter = add('rocketInfantry', 25.5 - VALUES.weapons.rocketInfantry.range + 0.1);
    orderAttack(state, shooter, slab);
    tick(state);
    expect(lost(slab)).toBe(0);
    expect(slab.grazing).toMatchObject({ mood: 'provoked', targetId: shooter.id });
  });

  it('for packs', () => {
    const pack = sendPack(state, { x: 20, y: 20 }, 6);
    const nippers = state.units.filter(({ type }) => type === 'nipper');
    const carrier = carrierAt(20.5, 22.5, FULL, 'wildlife');
    const shooter = add('rocketInfantry', 16.5, 20.5);
    orderAttack(state, shooter, nippers[0] as Unit);
    tick(state);
    expect(strengthOf(carrier)).toBeLessThan(FULL);
    expect(nippers.map(lost)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(pack.attacker).toMatchObject({ id: shooter.id });
  });
});
