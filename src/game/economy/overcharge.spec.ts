import { beforeEach, describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { CONSTRUCTIBLE_TYPES } from '../buildings/availability';
import { mayConstruct } from '../buildings/construction';
import { radarWorks } from '../buildings/radar';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import type { MissionEvent } from '../events';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { canMakeOf, SCENARIOS } from '../scenarios/scenario';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { announceFlare, flareStatus } from './flares';
import { factionFuel } from './fuel';
import { orderUnload } from './harvesting';
import { isFull, overchargeRefusal, surgeStatus } from './overcharge';

const { capacity, length, blackout, explosion, productionFactor, turretDamageFactor } =
  VALUES.overcharge;
const LENGTH = secondsToTicks(length);
const BLACKOUT = secondsToTicks(blackout);

const OPEN = Array.from({ length: 40 }, (_, y) =>
  y === 0 ? `B${'.'.repeat(38)}R` : '.'.repeat(40),
);

let state: MissionState;
beforeEach(() => {
  state = missionOn(...OPEN);
  // Only the flares that a test asks for.
  state.randomFlares = false;
  state.flare = null;
});

function add(type: BuildingType, x: number, y: number, faction: Faction = 'blue'): Building {
  return placeBuilding(state, type, faction, x, y, { finished: true });
}

/** A bank with a share of what it holds. */
function bank(x: number, y: number, share = 0): Building {
  const building = add('capacitorBank', x, y);
  building.charge = share * capacity;
  return building;
}

/** Plants that have as much fuel to spare as they produce. */
function plants(count: number): void {
  for (let i = 0; i < count; i++) add('fuelPlant', 30 + (i % 3) * 3, 20 + 3 * Math.floor(i / 3));
}

/** A flare that starts at a tick, told of or not. */
function flareAt(startTick: number): void {
  state.flare = {
    startTick,
    endTick: startTick + secondsToTicks(VALUES.flares.length),
    told: true,
    strength: 'ordinary',
  };
}

const overcharge = ({ id }: Building, faction: Faction = 'blue'): Command => ({
  type: 'overcharge',
  faction,
  buildingId: id,
});

/** Runs ticks and gives all events in them. */
function eventsOf(ticks: number): MissionEvent[] {
  const events: MissionEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    tick(state);
    events.push(...state.events);
  }
  return events;
}

describe('who can construct a capacitor bank (AC-BLD-008.1)', () => {
  it('only blue, and with a vehicle factory first', () => {
    expect(mayConstruct(state, 'blue', 'capacitorBank')).toBe(false);
    add('vehicleFactory', 2, 2);
    add('vehicleFactory', 2, 8, 'red');
    expect(mayConstruct(state, 'blue', 'capacitorBank')).toBe(true);
    expect(mayConstruct(state, 'red', 'capacitorBank')).toBe(false);
  });

  it('is offered in the practice battle and in no mission before 6', () => {
    const offered = Object.values(SCENARIOS)
      .filter((scenario) =>
        (canMakeOf(scenario, null)?.buildings ?? CONSTRUCTIBLE_TYPES).includes('capacitorBank'),
      )
      .map(({ name }) => name);
    expect(offered).toEqual([
      'test-mission',
      'collateralHarder',
      'hostileTakeover',
      'hostileTakeoverHarder',
      'runOnTheBank',
      'runOnTheBankHarder',
      'assetRecovery',
      'assetRecoveryHarder',
      'bigStrike',
      'shortSupply',
      'shockTreatment',
      'throughTheGardens',
    ]);
  });

  it('stands in no camp of an opponent (AC-BLD-008.10)', () => {
    for (const { name, buildings = [] } of Object.values(SCENARIOS)) {
      expect(
        buildings.some(({ type }) => type === 'capacitorBank'),
        name,
      ).toBe(false);
    }
  });
});

describe('filling a bank (AC-BLD-008.2)', () => {
  it('takes the production that is not needed, every second', () => {
    plants(1);
    add('vehicleFactory', 10, 2);
    const one = bank(2, 2);
    runTicks(state, TICK_RATE);
    expect(one.charge).toBeCloseTo(60);
  });

  it('is full after 50 seconds with 40 to spare, and tells so once', () => {
    plants(1);
    add('vehicleFactory', 10, 2);
    add('barracks', 14, 2);
    const one = bank(2, 2);
    const before = eventsOf(secondsToTicks(50) - 1);
    expect(isFull(one)).toBe(false);
    expect(before).toEqual([]);
    const after = eventsOf(secondsToTicks(5));
    expect(isFull(one)).toBe(true);
    expect(one.charge).toBe(capacity);
    expect(after).toEqual([{ type: 'bankFull', id: one.id, faction: 'blue', ...middleOf(one) }]);
  });

  it('stays as it is with nothing to spare, and with a lack', () => {
    const one = bank(2, 2, 0.5);
    runTicks(state, 20);
    expect(one.charge).toBe(capacity / 2);
    add('vehicleFactory', 10, 2);
    runTicks(state, 20);
    expect(one.charge).toBe(capacity / 2);
  });

  it('gets less in a flare, and nothing when that leaves nothing to spare', () => {
    plants(1);
    add('vehicleFactory', 10, 2);
    const one = bank(2, 2);
    flareAt(1);
    runTicks(state, TICK_RATE);
    expect(one.charge).toBeCloseTo(10);
    add('barracks', 14, 2);
    runTicks(state, TICK_RATE);
    expect(one.charge).toBeCloseTo(10);
  });

  it('is shared evenly by several', () => {
    plants(1);
    const banks = [bank(2, 2), bank(5, 2, 0.5)];
    runTicks(state, TICK_RATE);
    expect(banks.map(({ charge }) => charge)).toEqual([
      expect.closeTo(50),
      expect.closeTo(capacity / 2 + 50),
    ]);
  });

  it('goes to the others when one is full, with what is left over in the last tick too', () => {
    plants(1);
    const full = bank(2, 2, 1);
    const nearly = bank(5, 2);
    nearly.charge = capacity - 1;
    const empty = bank(8, 2);
    runTicks(state, 1);
    expect(full.charge).toBe(capacity);
    expect(nearly.charge).toBe(capacity);
    expect(empty.charge).toBeCloseTo(100 / TICK_RATE - 1);
  });

  it('is not for a bank that rises, nor from the plants of the other side', () => {
    add('fuelPlant', 30, 30, 'red');
    const one = bank(2, 2);
    const rising = placeBuilding(state, 'capacitorBank', 'blue', 5, 2, { finished: false });
    runTicks(state, 10);
    expect(one.charge).toBe(0);
    plants(1);
    runTicks(state, 10);
    expect(one.charge).toBeGreaterThan(0);
    expect(rising.charge ?? 0).toBe(0);
  });
});

describe('starting an overcharge (AC-BLD-008.4, 008.6, 008.8)', () => {
  it('empties that bank only, and lasts as long as in values.md', () => {
    const [one, other] = [bank(2, 2, 1), bank(5, 2, 1)];
    tick(state, [overcharge(one)]);
    expect(one.charge).toBe(0);
    expect(other.charge).toBe(capacity);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'overcharge', seconds: length });
    expect(surgeStatus(state, 'red')).toEqual({ phase: 'none' });
    runTicks(state, LENGTH - 1);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'overcharge', seconds: 1 });
    runTicks(state, 1);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
  });

  it('tells so once, and not when it is refused (AC-SND-001.6)', () => {
    const [one, other] = [bank(2, 2, 1), bank(5, 2, 1)];
    const told = () => state.events.filter(({ type }) => type === 'surgeBegan');
    tick(state, [overcharge(one)]);
    expect(told()).toEqual([{ type: 'surgeBegan', kind: 'overcharge', faction: 'blue' }]);
    tick(state, [overcharge(other)]);
    expect(told()).toEqual([]);
    expect(eventsOf(LENGTH).filter(({ type }) => type === 'surgeBegan')).toEqual([]);
  });

  it('is refused for a bank that is not full, rises, is gone or is not theirs', () => {
    const low = bank(2, 2, 0.99);
    const full = bank(5, 2, 1);
    const plant = add('fuelPlant', 8, 2);
    const commands = [
      overcharge(low),
      overcharge(plant),
      overcharge(full, 'red'),
      { type: 'overcharge', faction: 'blue', buildingId: 999 } as const,
    ];
    tick(state, commands);
    full.finished = false;
    tick(state, [overcharge(full)]);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(full.charge).toBe(capacity);
  });

  it('is refused while another lasts, and banks fill during it', () => {
    plants(1);
    const [one, other] = [bank(2, 2, 1), bank(5, 2, 1)];
    tick(state, [overcharge(one)]);
    runTicks(state, 10);
    expect(one.charge).toBeGreaterThan(0);
    expect(overchargeRefusal(state, other)).toBe('under way');
    tick(state, [overcharge(other)]);
    expect(other.charge).toBe(capacity);
    runTicks(state, LENGTH - 11);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(overchargeRefusal(state, other)).toBeNull();
    tick(state, [overcharge(other)]);
    expect(surgeStatus(state, 'blue').phase).toBe('overcharge');
  });

  it('is refused from the first tick of a flare to its last, and not after its warning', () => {
    const one = bank(2, 2, 1);
    announceFlare(state);
    const { startTick = 0, endTick = 0 } = state.flare ?? {};
    runTicks(state, startTick - 1);
    expect(flareStatus(state).phase).toBe('coming');
    expect(overchargeRefusal(state, one)).toBeNull();
    tick(state, [overcharge(one)]);
    expect(overchargeRefusal(state, one)).toBe('flare');
    expect(one.charge).toBe(capacity);
    runTicks(state, endTick - 1 - state.tick);
    expect(overchargeRefusal(state, one)).toBe('flare');
    tick(state, [overcharge(one)]);
    expect(one.charge).toBe(0);
  });

  it('says that a bank is not full', () => {
    expect(overchargeRefusal(state, bank(2, 2, 0.5))).toBe('not full');
  });
});

describe('what an overcharge does (AC-BLD-008.5)', () => {
  /** How many ticks a building takes for its first unit, with an overcharge at a tick if any. */
  function ticksToMake(type: 'barracks' | 'vehicleFactory', startAt?: number): number {
    plants(2);
    const one = bank(2, 2, 1);
    const building = add(type, 10, 10);
    const unit = type === 'barracks' ? 'rifleInfantry' : 'mainTank';
    building.production = { queue: [unit], progress: 0, rally: null };
    for (let ticks = 1; ticks < 10_000; ticks++) {
      tick(state, ticks === startAt ? [overcharge(one)] : []);
      if (building.production.queue.length === 0) return ticks;
    }
    throw new Error('never made');
  }

  it.each(['barracks', 'vehicleFactory'] as const)('makes the %s twice as fast', (type) => {
    const time = VALUES.units[type === 'barracks' ? 'rifleInfantry' : 'mainTank'].buildTime;
    expect(ticksToMake(type, 1)).toBe(secondsToTicks(time) / productionFactor);
  });

  it('goes on with a unit that is half made from where it is', () => {
    const half = secondsToTicks(VALUES.units.rifleInfantry.buildTime) / 2;
    expect(ticksToMake('barracks', half + 1)).toBe(half + half / productionFactor);
  });

  it('ends for a unit that takes longer', () => {
    plants(2);
    const one = bank(2, 2, 1);
    const factory = add('vehicleFactory', 10, 10);
    factory.production = { queue: ['mobileCamp', 'mobileCamp'], progress: 0, rally: null };
    tick(state, [overcharge(one)]);
    runTicks(state, LENGTH - 1);
    const during = LENGTH * productionFactor - secondsToTicks(VALUES.units.mobileCamp.buildTime);
    expect(factory.production.progress).toBe(during);
    runTicks(state, 10);
    expect(factory.production.progress).toBe(during + 10);
  });

  it('slows with a lack of fuel as always, because the need stays the same', () => {
    plants(1);
    for (let i = 0; i < 5; i++) add('vehicleFactory', 2 + i * 4, 30);
    const one = bank(2, 2, 1);
    const barracks = add('barracks', 10, 10);
    barracks.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
    const before = factionFuel(state, 'blue');
    tick(state, [overcharge(one)]);
    expect(factionFuel(state, 'blue')).toEqual(before);
    expect(barracks.production.progress).toBeCloseTo(before.efficiency * productionFactor);
  });

  /** What one shot of a turret takes from a tank, which stands beside it. */
  function turretDamage(owner: Faction, overcharged: boolean): number {
    add('fuelPlant', 30, 30, owner);
    add('gunTurret', 10, 10, owner);
    const one = bank(2, 2, 1);
    const target = createUnit(state, 'mainTank', owner === 'blue' ? 'red' : 'blue', 12.5, 10.5);
    const { health } = target;
    tick(state, overcharged ? [overcharge(one)] : []);
    return health - target.health;
  }

  it('makes gun turrets do half as much damage again, on top of research', () => {
    state.bonuses = ['strongerTurrets'];
    const perShot = VALUES.weapons.gunTurret.damagePerSecond * 0.8;
    expect(turretDamage('blue', true)).toBeCloseTo(
      perShot * VALUES.bonuses.strongerTurrets * turretDamageFactor,
    );
  });

  it('changes nothing for a turret without one', () => {
    const perShot = VALUES.weapons.gunTurret.damagePerSecond * 0.8;
    expect(turretDamage('blue', false)).toBeCloseTo(perShot);
  });

  it('marks the shots it makes stronger, for their flash', () => {
    turretDamage('blue', true);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'fired', overcharged: true }),
    );
    state = missionOn(...OPEN);
    turretDamage('blue', false);
    const shot = state.events.find(({ type }) => type === 'fired');
    expect(shot).toBeDefined();
    expect(shot).not.toHaveProperty('overcharged');
  });

  it("doesn't help the turrets of the other side", () => {
    const perShot = VALUES.weapons.gunTurret.damagePerSecond * 0.8;
    expect(turretDamage('red', true)).toBeCloseTo(perShot);
  });
});

describe('a blackout (AC-BLD-008.7)', () => {
  /** Starts an overcharge in tick 1, with a flare that starts in the given tick after it. */
  function overchargeBefore(flareTick: number) {
    plants(9);
    const banks = [bank(2, 2, 1), bank(5, 2, 1), bank(8, 2, 0.5)];
    add('radar', 10, 10);
    add('gunTurret', 14, 10);
    const barracks = add('barracks', 10, 14);
    const pump = add('waterPump', 14, 14);
    flareAt(flareTick);
    tick(state, [overcharge(banks[0] as Building)]);
    return { banks, barracks, pump };
  }

  it('comes with a flare that starts in the last tick of an overcharge', () => {
    const { banks } = overchargeBefore(LENGTH);
    runTicks(state, LENGTH - 2);
    expect(surgeStatus(state, 'blue').phase).toBe('overcharge');
    runTicks(state, 1);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'blackout', seconds: blackout });
    expect(banks.map(({ charge }) => charge)).toEqual([0, 0, 0]);
  });

  it('tells so once, in the tick in which the flare starts (AC-SND-001.6)', () => {
    overchargeBefore(10);
    expect(eventsOf(8).filter(({ type }) => type === 'surgeBegan')).toEqual([]);
    tick(state);
    expect(state.flare?.startTick).toBe(state.tick);
    expect(state.events).toContainEqual({ type: 'surgeBegan', kind: 'blackout', faction: 'blue' });
    expect(eventsOf(BLACKOUT + 5).filter(({ type }) => type === 'surgeBegan')).toEqual([]);
  });

  it("doesn't come with one that starts a tick later", () => {
    const { banks } = overchargeBefore(LENGTH + 1);
    runTicks(state, LENGTH);
    expect(flareStatus(state).phase).toBe('under way');
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(banks[1]?.charge).toBe(capacity);
  });

  it("doesn't come with a flare alone", () => {
    const one = bank(2, 2, 1);
    flareAt(5);
    runTicks(state, 10);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(one.charge).toBe(capacity);
  });

  it('stops all that needs fuel for its time, with however many plants, and then the flare counts', () => {
    const { banks, barracks } = overchargeBefore(10);
    barracks.production = { queue: ['rocketInfantry'], progress: 0, rally: null };
    runTicks(state, 8);
    const progress = barracks.production.progress;
    const { water } = state.resources.blue;
    const enemy = createUnit(state, 'harvester', 'red', 16.5, 10.5);
    const { health } = enemy;
    runTicks(state, BLACKOUT);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'blackout', seconds: 1 });
    expect(factionFuel(state, 'blue')).toMatchObject({ production: 0, efficiency: 0 });
    expect(barracks.production.progress).toBe(progress);
    expect(state.resources.blue.water).toBe(water);
    expect(enemy.health).toBe(health);
    expect(banks.every(({ charge }) => charge === 0)).toBe(true);
    runTicks(state, 1);
    // Nine plants at half still have enough.
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(flareStatus(state).phase).toBe('under way');
    expect(factionFuel(state, 'blue')).toMatchObject({ production: 450, efficiency: 1 });
    expect(barracks.production.progress).toBe(progress + 1);
    expect(enemy.health).toBeLessThan(health);
    expect(banks[0]?.charge).toBeGreaterThan(0);
  });

  it('stops unloading at a refinery (AC-ECO-004.3)', () => {
    overchargeBefore(10);
    const refinery = add('substrateRefinery', 20, 10);
    const harvester = createUnit(state, 'harvester', 'blue', 22, 12.8);
    orderUnload(state, harvester, refinery.id);
    if (!harvester.harvest) throw new Error('no harvest');
    harvester.harvest.load = VALUES.economy.harvesterLoad;
    const { substrate } = state.resources.blue;
    // Still arriving, or with a part of it unloaded, when the blackout starts.
    runTicks(state, 9);
    const before = state.resources.blue.substrate;
    runTicks(state, BLACKOUT - 1);
    expect(surgeStatus(state, 'blue').phase).toBe('blackout');
    expect(harvester.harvest.phase).toBe('unloading');
    expect(state.resources.blue.substrate).toBe(before);
    runTicks(state, secondsToTicks(8));
    expect(state.resources.blue.substrate).toBe(substrate + VALUES.economy.harvesterLoad);
  });

  it('stops the radar, also when the flare is over before it', () => {
    overchargeBefore(10);
    expect(radarWorks(state, 'blue')).toBe(true);
    runTicks(state, 9);
    // One of today's flares lasts longer.
    state.flare = null;
    expect(radarWorks(state, 'blue')).toBe(false);
    runTicks(state, BLACKOUT - 1);
    expect(radarWorks(state, 'blue')).toBe(false);
    runTicks(state, 1);
    expect(radarWorks(state, 'blue')).toBe(true);
  });

  it('leaves the other side alone', () => {
    add('fuelPlant', 30, 35, 'red');
    add('barracks', 34, 35, 'red');
    overchargeBefore(10);
    runTicks(state, 20);
    expect(factionFuel(state, 'red').efficiency).toBe(1);
  });
});

describe('a bank that is destroyed (AC-BLD-008.9)', () => {
  /** The health that something has lost. */
  const lost = (thing: Unit | Building, full: number) => full - thing.health;

  it('damages everything near when it is full, on both sides and wild, by the distance from its edge', () => {
    // It covers tiles 10 and 11.
    const one = bank(10, 10, 1);
    const { reach, damage } = explosion;
    const within = reach - 0.01;
    const near = [
      createUnit(state, 'harvester', 'blue', 12 + within, 10.3),
      createUnit(state, 'harvester', 'red', 12 + within, 11.8),
    ];
    const slab = createUnit(state, 'slab', 'wildlife', 10.5, 10 - within);
    const beyond = createUnit(state, 'harvester', 'blue', 9.9 - reach, 13);
    const own = add('fuelPlant', 10, 14);
    const theirs = add('barracks', 6, 10, 'red');
    const farther = add('barracks', 10, 4, 'red');
    one.health = 0;
    tick(state);
    for (const unit of near) expect(lost(unit, 500)).toBe(damage);
    expect(lost(slab, 400)).toBe(damage);
    expect(lost(beyond, 500)).toBe(0);
    expect(lost(own, 600)).toBe(damage);
    expect(lost(theirs, 700)).toBe(damage);
    // Its lower edge is at 6, which is 4 from the bank.
    expect(lost(farther, 700)).toBe(0);
    expect(state.events).toContainEqual({
      type: 'exploded',
      id: one.id,
      faction: 'blue',
      ...middleOf(one),
    });
    runTicks(state, 1);
    expect(lost(own, 600)).toBe(damage);
  });

  it('explodes in the tick in which a shot destroys it', () => {
    const one = bank(10, 10, 1);
    one.health = 1;
    const own = add('fuelPlant', 10, 13);
    const tank = createUnit(state, 'mainTank', 'red', 16, 11);
    tick(state, [{ type: 'attack', faction: 'red', unitIds: [tank.id], targetId: one.id }]);
    for (let i = 0; i < 100 && state.buildings.includes(one); i++) tick(state);
    expect(state.events.map(({ type }) => type)).toContain('fired');
    expect(state.events.map(({ type }) => type)).toContain('exploded');
    expect(lost(own, 600)).toBe(explosion.damage);
  });

  it('just falls when it is not full', () => {
    const one = bank(10, 10, 0.99);
    const own = add('fuelPlant', 13, 10);
    one.health = 0;
    tick(state);
    expect(own.health).toBe(600);
    expect(state.events.map(({ type }) => type)).toEqual(['destroyed']);
  });

  it('removes what it destroys in the same tick', () => {
    const one = bank(10, 10, 1);
    createUnit(state, 'rifleInfantry', 'blue', 13, 11);
    add('wall', 13, 13);
    one.health = 0;
    tick(state);
    expect(state.units).toHaveLength(0);
    expect(state.buildings).toHaveLength(1);
    expect(state.buildings[0]?.health).toBe(50);
  });

  it('sets off another full one that it destroys, each once, and ends', () => {
    const banks = [bank(10, 10, 1), bank(13, 10, 1), bank(16, 10, 1)];
    for (const { id } of banks) {
      const building = state.buildings.find((candidate) => candidate.id === id);
      if (building) building.health = 200;
    }
    (banks[0] as Building).health = 0;
    // Only within reach of the last one.
    const plant = add('fuelPlant', 19, 10);
    tick(state);
    expect(state.buildings).toEqual([plant]);
    expect(plant.health).toBe(600 - explosion.damage);
    expect(state.events.filter(({ type }) => type === 'exploded')).toHaveLength(3);
  });

  it('leaves another that stands, and one that is not full has no explosion of its own', () => {
    const one = bank(10, 10, 1);
    const whole = bank(13, 10, 1);
    const low = bank(10, 13, 0.5);
    low.health = 100;
    one.health = 0;
    tick(state);
    expect(state.buildings).toEqual([whole]);
    expect(whole.health).toBe(500 - explosion.damage);
    expect(state.events.filter(({ type }) => type === 'exploded')).toHaveLength(1);
  });
});
