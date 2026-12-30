import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { type Faction, FACTIONS, type Side } from '../faction';
import { type MissionState, tick } from '../mission';
import { sendFromEdge } from '../story/reinforcements';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { standDeployed } from '../units/mech';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, type RaidForce, type UnitType, VALUES } from '../values';
import { createHarvestPacks } from '../wildlife/harvest-packs';
import { sendPack } from '../wildlife/packs';
import { hasGivenUp, isEnemy } from './gave-up';
import { createPatrol } from './guards';
import { sendRaidFromEdge, sendRaidFromOutpost } from './raids';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

/** 50 by 24 tiles of open ground, with a nest in the south. */
const ROWS = Array.from({ length: 24 }, (_, y) => {
  // `R` is where a timer raid of an opponent without a camp centre is measured from.
  if (y === 0) return `${'B'.padEnd(49, '.')}R`;
  return y === 20 ? `${'.'.repeat(10)}n${'.'.repeat(39)}` : '.'.repeat(50);
});
/** Long enough for everybody to load, aim, look for somebody and set out. */
const A_WHILE = secondsToTicks(12);

const add = (state: MissionState, type: UnitType, x: number, y: number, faction: Side = 'blue') =>
  createUnit(state, type, faction, x, y);
const build = (
  state: MissionState,
  type: BuildingType,
  x: number,
  y: number,
  faction: Faction = 'green',
) => placeBuilding(state, type, faction, x, y, { finished: true });

/** A mission with a head office of Shinsei's in the far corner, out of everybody's way. */
function city(create = missionOn): { state: MissionState; office: Building } {
  const state = create(...ROWS);
  return { state, office: build(state, 'headOffice', 45, 19) };
}

/** Destroys the head office, and runs the tick in which that counts. */
function fall(state: MissionState, office: Building, commands: Command[] = []): void {
  office.health = 0;
  tick(state, commands);
}

const attack = (targetId: number, ...units: Unit[]): Command => ({
  type: 'attack',
  faction: 'blue',
  unitIds: units.map(({ id }) => id),
  targetId,
});

/** Runs for a while, and returns which sides fired. */
function firingSides(state: MissionState, ticks = A_WHILE): Set<Side> {
  const sides = new Set<Side>();
  for (let i = 0; i < ticks; i++) {
    tick(state);
    for (const event of state.events) if (event.type === 'fired') sides.add(event.faction);
  }
  return sides;
}

const placesOf = (units: readonly Unit[]) => units.map(({ x, y }) => ({ x, y }));
const of = (state: MissionState, faction: Side) =>
  state.units.filter((unit) => unit.faction === faction);

describe('a city gives up when its head office is destroyed (AC-WAR-011.6)', () => {
  it('whichever faction it belongs to (AC-BLD-011.5), and nobody else', () => {
    for (const faction of FACTIONS) {
      const state = missionOn(...ROWS);
      const office = build(state, 'headOffice', 45, 19, faction);
      tick(state);
      expect(state.gaveUp).toEqual([]);
      expect(hasGivenUp(state, faction)).toBe(false);
      fall(state, office);
      expect(state.gaveUp).toEqual([faction]);
      expect(FACTIONS.filter((one) => hasGivenUp(state, one))).toEqual([faction]);
      expect(structuredClone(state).gaveUp).toEqual([faction]);
    }
  });

  it('and not when it loses any other building', () => {
    const { state } = city();
    const plant = build(state, 'fuelPlant', 30, 5);
    plant.health = 0;
    tick(state);
    expect(state.gaveUp).toEqual([]);
  });

  it('is then no enemy of anybody, and nobody of it', () => {
    const { state, office } = city();
    expect(isEnemy(state, 'blue', 'green')).toBe(true);
    expect(isEnemy(state, 'blue', 'blue')).toBe(false);
    fall(state, office);
    for (const side of ['blue', 'red', 'wildlife'] as const) {
      expect(isEnemy(state, side, 'green')).toBe(false);
      expect(isEnemy(state, 'green', side)).toBe(false);
    }
    expect(isEnemy(state, 'blue', 'red')).toBe(true);
    expect(isEnemy(state, 'wildlife', 'blue')).toBe(true);
  });
});

describe('the units of a side that gave up (AC-WAR-011.6)', () => {
  it.each<UnitType>([
    'rifleInfantry',
    'rocketInfantry',
    'mainTank',
    'scoutVehicle',
    'mech',
    'augmentedTrooper',
    'tamedBeast',
    'chimera',
  ])('neither fire nor are fired at: %s', (type) => {
    const { state, office } = city();
    const unit = add(state, type, 20.5, 8.5, 'green');
    // Near enough for a beast, which reaches no farther than a tile.
    const tank = add(state, 'mainTank', 21.5, 8.5);
    tank.health = unit.health = 1e6;
    expect(firingSides(state)).toEqual(new Set(['blue', 'green']));
    fall(state, office);
    const before = [unit.health, tank.health];
    expect(firingSides(state).size).toBe(0);
    // One that is alive goes on healing.
    expect(unit.health).toBeGreaterThanOrEqual(before[0] as number);
    expect(tank.health).toBe(before[1]);
    expect(unit.targetId).toBeNull();
    expect(tank.targetId).toBeNull();
  });

  it('nor does a deployed mech', () => {
    const { state, office } = city();
    const mech = add(state, 'mech', 20.5, 8.5, 'green');
    expect(standDeployed(state, mech)).toBe(true);
    const tank = add(state, 'mainTank', 23.5, 8.5);
    tank.health = mech.health = 1e6;
    expect(firingSides(state)).toEqual(new Set(['blue', 'green']));
    fall(state, office);
    expect(firingSides(state).size).toBe(0);
    expect(mech.deployed).toBeDefined();
  });

  it('nor do gun turrets, of either side', () => {
    const { state, office } = city();
    build(state, 'fuelPlant', 30, 2);
    build(state, 'fuelPlant', 5, 2, 'blue');
    build(state, 'gunTurret', 20, 8);
    build(state, 'gunTurret', 20, 12, 'blue');
    const tank = add(state, 'mainTank', 23.5, 8.5);
    const enemy = add(state, 'mainTank', 23.5, 12.5, 'green');
    tank.health = enemy.health = 1e6;
    const shooters = new Set<number>();
    for (let i = 0; i < A_WHILE; i++) {
      tick(state);
      for (const event of state.events) if (event.type === 'fired') shooters.add(event.shooterId);
    }
    expect(shooters.size).toBe(4);
    fall(state, office);
    expect(firingSides(state).size).toBe(0);
  });

  it('stay where they are, whatever they were doing', () => {
    const { state, office } = city();
    const tank = add(state, 'mainTank', 25.5, 5.5);
    tank.health = 1e6;
    const group = addGuardGroup(
      state,
      'park',
      { x: 20.5, y: 5.5 },
      { alertRange: 8, chaseLimit: 12 },
      'green',
    );
    addGuard(state, group, 'tamedBeast', 19.5, 5.5);
    const way = [
      { x: 30.5, y: 15.5 },
      { x: 40.5, y: 15.5 },
    ];
    const walkers = addGuardGroup(
      state,
      'walkers',
      { x: 30.5, y: 15.5 },
      { alertRange: 4, chaseLimit: 8 },
      'green',
    );
    walkers.patrol = createPatrol(way, { x: 30.5, y: 15.5 });
    addGuard(state, walkers, 'augmentedTrooper', 30.5, 15.5);
    runTicks(state, 20);
    expect(of(state, 'green').every(({ travel, order }) => travel || order)).toBe(true);
    fall(state, office);
    const places = placesOf(of(state, 'green'));
    runTicks(state, A_WHILE);
    expect(placesOf(of(state, 'green'))).toEqual(places);
    expect(of(state, 'green').every(({ order, travel }) => !order && !travel)).toBe(true);
  });

  it("don't go for whoever comes near later, and don't repair or harvest", () => {
    const { state, office } = city();
    const group = addGuardGroup(
      state,
      'park',
      { x: 20.5, y: 5.5 },
      { alertRange: 8, chaseLimit: 12 },
      'green',
    );
    addGuard(state, group, 'tamedBeast', 20.5, 5.5);
    add(state, 'repairBot', 30.5, 7.5, 'green');
    const plant = build(state, 'fuelPlant', 32, 6);
    build(state, 'substrateRefinery', 36, 6);
    state.map.substrate[12 * 50 + 38] = 200;
    add(state, 'harvester', 38.5, 10.5, 'green');
    fall(state, office);
    plant.health = 100;
    const places = placesOf(of(state, 'green'));
    add(state, 'scoutVehicle', 23.5, 5.5);
    runTicks(state, A_WHILE);
    expect(placesOf(of(state, 'green'))).toEqual(places);
    expect(plant.health).toBe(100);
  });

  it('no longer keep workers for themselves', () => {
    const { state, office } = city();
    const group = add(state, 'workers', 20.5, 8.5, 'green');
    add(state, 'mainTank', 21.5, 8.5, 'green').health = 1e6;
    add(state, 'mainTank', 19.5, 8.5).health = 1e6;
    runTicks(state, A_WHILE);
    expect(group.faction).toBe('green');
    fall(state, office);
    runTicks(state, secondsToTicks(VALUES.workers.timeToGoOver) + 1);
    expect(group.faction).toBe('blue');
  });

  it('get no workers back that the player leaves alone', () => {
    const { state, office } = city();
    state.workersGoBack = true;
    const group = add(state, 'workers', 20.5, 8.5);
    fall(state, office);
    runTicks(state, secondsToTicks(VALUES.workers.timeToGoBack) + 1);
    expect(group.faction).toBe('blue');
  });

  it('are workers too, who walk no farther', () => {
    const { state, office } = city();
    const group = add(state, 'workers', 20.5, 8.5, 'green');
    if (!group.workers) throw new Error('No workers');
    group.workers.home = { x: 40.5, y: 8.5 };
    group.workers.onOwnWay = true;
    runTicks(state, 20);
    expect(group.x).toBeGreaterThan(20.5);
    fall(state, office);
    const places = placesOf([group]);
    runTicks(state, 40);
    expect(placesOf([group])).toEqual(places);
  });

  it("aren't hurt by a flare, which they can't take shelter from any more", () => {
    const { state, office } = city();
    state.flaresHurtUnits = true;
    const theirs = add(state, 'scoutVehicle', 20.5, 8.5, 'green');
    const own = add(state, 'scoutVehicle', 35.5, 8.5);
    fall(state, office);
    state.flare = {
      startTick: state.tick,
      endTick: state.tick + secondsToTicks(10),
      told: true,
      strength: 'ordinary',
    };
    runTicks(state, secondsToTicks(5));
    expect(own.health).toBeLessThan(VALUES.units.scoutVehicle.health);
    expect(theirs.health).toBe(VALUES.units.scoutVehicle.health);
  });

  it('leaves everybody else to fight on', () => {
    const { state, office } = city();
    add(state, 'mainTank', 20.5, 8.5, 'red').health = 1e6;
    add(state, 'mainTank', 22.5, 8.5).health = 1e6;
    fall(state, office);
    expect(firingSides(state)).toEqual(new Set(['blue', 'red']));
  });
});

describe('nobody else comes from a side that gave up (AC-WAR-011.6)', () => {
  const FORCE: RaidForce = { rifleInfantry: 4, rocketInfantry: 4, mainTank: 0 };

  function withCamp(force: RaidForce = FORCE) {
    const { state, office } = city();
    const target = build(state, 'fuelPlant', 5, 10, 'blue');
    addGuardGroup(state, 'camp', { x: 32, y: 10 }, { alertRange: 4, chaseLimit: 8 }, 'green');
    const barracks = build(state, 'barracks', 32, 10);
    const send = () =>
      sendRaidFromOutpost(state, {
        number: 1,
        outpost: 'camp',
        units: force,
        at: target,
        targets: [{ building: 'any' }],
      });
    return { state, office, barracks, send };
  }

  it('has a raid on its way stay where it is, and never get to its target', () => {
    const { state, office, send } = withCamp();
    send();
    runTicks(state, secondsToTicks(8));
    const raiders = of(state, 'green');
    expect(raiders).toHaveLength(8);
    expect(raiders.every(({ travel }) => travel)).toBe(true);
    fall(state, office);
    const places = placesOf(raiders);
    expect(state.raids.active).toEqual([]);
    runTicks(state, A_WHILE);
    expect(placesOf(raiders)).toEqual(places);
  });

  it('has those who still wait in the barracks never come out', () => {
    // More than there is room for round a barracks, so that some wait.
    const { state, office, send } = withCamp({ ...FORCE, rifleInfantry: 30 });
    send();
    // Only as many as there is room for come out in the first tick.
    fall(state, office);
    const out = of(state, 'green').length;
    expect(out).toBeLessThan(34);
    runTicks(state, A_WHILE);
    expect(of(state, 'green')).toHaveLength(out);
  });

  it('sends no raid afterwards, from a barracks, from an edge or by the timer', () => {
    const { state, office, send } = withCamp();
    state.raids.faction = 'green';
    state.raids.targets = [{ building: 'any' }];
    runTicks(state, 5);
    expect(state.raids.nextTick).not.toBeNull();
    fall(state, office);
    send();
    sendRaidFromEdge(state, {
      number: 2,
      faction: 'green',
      units: FORCE,
      edge: 'east',
      at: { x: 5, y: 10 },
      targets: [{ building: 'any' }],
    });
    runTicks(state, 5);
    expect(state.raids.nextTick).toBeNull();
    expect(state.raids.active).toEqual([]);
    expect(of(state, 'green')).toEqual([]);
  });

  it("lets another faction's raid go on", () => {
    const { state, office } = withCamp();
    sendRaidFromEdge(state, {
      number: 1,
      units: FORCE,
      edge: 'east',
      at: { x: 5, y: 10 },
      targets: [{ building: 'any' }],
    });
    fall(state, office);
    // The player sees the whole edge, where a raid would wait for a while before it came in.
    state.vision.blue.watchers.fill(0);
    runTicks(state, 5);
    expect(of(state, 'red').length).toBeGreaterThan(0);
    expect(state.raids.active).toHaveLength(1);
  });

  it('brings in no reinforcements of its own, but those of the player', () => {
    const { state, office } = city();
    fall(state, office);
    const group = { units: ['rifleInfantry'], edge: 'west', to: { x: 5, y: 10 } } as const;
    sendFromEdge(state, { faction: 'green', ...group });
    sendFromEdge(state, { faction: 'blue', ...group });
    state.vision.blue.watchers.fill(0);
    runTicks(state, 5);
    expect(of(state, 'green')).toEqual([]);
    expect(of(state, 'blue')).toHaveLength(1);
  });

  it('nor those who were on their way in already', () => {
    const { state, office } = city();
    const group = { units: ['rifleInfantry'], edge: 'west', to: { x: 5, y: 10 } } as const;
    sendFromEdge(state, { faction: 'green', ...group });
    sendFromEdge(state, { faction: 'blue', ...group });
    expect(state.arrivals).toHaveLength(2);
    // Nobody comes in where the player sees it, so both still wait when the office falls.
    state.vision.blue.watchers.fill(1);
    fall(state, office);
    state.vision.blue.watchers.fill(0);
    runTicks(state, 5);
    expect(of(state, 'green')).toEqual([]);
    expect(of(state, 'blue')).toHaveLength(1);
  });

  it('finishes no unit that it was making, and replaces no harvester', () => {
    const { state, office } = city();
    build(state, 'fuelPlant', 30, 2);
    build(state, 'substrateRefinery', 36, 2);
    const factory = build(state, 'vehicleFactory', 30, 8);
    factory.production = {
      queue: ['scoutVehicle'],
      progress: secondsToTicks(VALUES.units.scoutVehicle.buildTime) - 20,
      rally: null,
    };
    state.opponentHarvesting = {
      faction: 'green',
      most: 1,
      refuge: null,
      due: [state.tick + 20],
    };
    fall(state, office);
    runTicks(state, A_WHILE);
    expect(of(state, 'green')).toEqual([]);
  });

  it('sends no new packs either, by a script or for harvesters (AC-WAR-011.8)', () => {
    const { state, office } = city();
    const nest = { x: 10, y: 20 };
    state.harvestPacks = createHarvestPacks();
    state.harvestPacks.due.push(15 * 50 + 10);
    add(state, 'harvester', 5.5, 5.5);
    expect(sendPack(state, nest, 4).unitIds).toHaveLength(4);
    tick(state);
    const before = of(state, 'wildlife').length;
    expect(before).toBeGreaterThan(4);
    state.harvestPacks.due.push(15 * 50 + 10);
    // In the tick of the fall one may still come.
    fall(state, office);
    const nippers = of(state, 'wildlife').length;
    const { nextId } = state;
    sendPack(state, nest, 4);
    if (state.harvestPacks) state.harvestPacks.due.push(15 * 50 + 10);
    runTicks(state, 5);
    expect(of(state, 'wildlife').length).toBeLessThanOrEqual(nippers);
    expect(state.nextId).toBe(nextId);
  });
});

describe('shots and orders that were meant for a side that gave up (AC-WAR-011.6)', () => {
  it.each<[string, Faction, Faction]>([
    ["the player's", 'blue', 'green'],
    ['its own', 'green', 'blue'],
  ])('has a shell in the air do nothing: %s', (_, shooter, other) => {
    const { state, office } = city();
    const gun = add(state, 'artillery', 20.5, 8.5, shooter);
    const unit = add(state, 'harvester', 28.5, 8.5, other);
    const plant = build(state, 'fuelPlant', 28, 9, other);
    for (let i = 0; i < 200 && state.shells.length === 0; i++) tick(state);
    expect(state.shells).toHaveLength(1);
    expect(gun.targetId).not.toBeNull();
    fall(state, office);
    const before = [unit.health, plant.health];
    runTicks(state, A_WHILE);
    expect(state.shells).toEqual([]);
    expect([unit.health, plant.health]).toEqual(before);
  });

  it("isn't hurt when a full bank of the player's explodes", () => {
    const { state, office } = city();
    const unit = add(state, 'mainTank', 23.5, 8.5, 'green');
    const plant = build(state, 'fuelPlant', 23, 10);
    const bank = build(state, 'capacitorBank', 21, 8, 'blue');
    fall(state, office);
    // Only now, or it would fire at the tank in the tick of the fall.
    const own = add(state, 'mainTank', 19.5, 8.5);
    bank.charge = VALUES.overcharge.capacity;
    bank.health = 0;
    tick(state);
    expect(state.events.some(({ type }) => type === 'exploded')).toBe(true);
    expect(own.health).toBeLessThan(VALUES.units.mainTank.health);
    expect(unit.health).toBe(VALUES.units.mainTank.health);
    expect(plant.health).toBe(VALUES.buildings.fuelPlant.health);
  });

  it('ends an attack that was ordered before, and one ordered in the same tick', () => {
    const { state, office } = city();
    const barracks = build(state, 'barracks', 30, 8);
    const enemy = add(state, 'harvester', 30.5, 14.5, 'green');
    const [first, second, third] = [6.5, 8.5, 10.5].map((y) => add(state, 'mainTank', 12.5, y));
    if (!first || !second || !third) throw new Error('no tanks');
    tick(state, [attack(barracks.id, first)]);
    runTicks(state, 10);
    expect(first.order?.type).toBe('attack');
    fall(state, office, [attack(barracks.id, second), attack(enemy.id, third)]);
    for (const tank of [first, second, third]) {
      expect(tank.order).toBeNull();
      expect(tank.travel).toBeNull();
    }
    expect(firingSides(state).size).toBe(0);
    expect(barracks.health).toBe(VALUES.buildings.barracks.health);
  });

  it('ends one on a building that is out of sight', () => {
    const { state, office } = city(coveredMissionOn);
    const barracks = build(state, 'barracks', 30, 8);
    const scout = add(state, 'scoutVehicle', 27.5, 8.5);
    runTicks(state, 2);
    state.units = state.units.filter((unit) => unit !== scout);
    const tank = add(state, 'mainTank', 8.5, 8.5);
    runTicks(state, 2);
    tick(state, [attack(barracks.id, tank)]);
    expect(tank.order).toMatchObject({ type: 'attack', remembered: { type: 'barracks' } });
    fall(state, office);
    expect(tank.order).toBeNull();
  });

  it('refuses one that is ordered later, says so, and leaves the units at what they did', () => {
    const { state, office } = city();
    const barracks = build(state, 'barracks', 30, 8);
    const enemy = add(state, 'harvester', 30.5, 14.5, 'green');
    const tank = add(state, 'mainTank', 12.5, 8.5);
    fall(state, office);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 12.5, y: 20.5 }]);
    const { order } = tank;
    for (const [target, at] of [
      [barracks, { x: 31, y: 9 }],
      [enemy, { x: 30.5, y: 14.5 }],
    ] as const) {
      tick(state, [attack(target.id, tank)]);
      expect(state.events).toEqual([
        { type: 'targetGaveUp', id: target.id, faction: 'blue', ...at },
      ]);
      expect(tank.order).toBe(order);
    }
  });

  it('refuses one on a building that is only remembered', () => {
    const { state, office } = city(coveredMissionOn);
    const barracks = build(state, 'barracks', 30, 8);
    const scout = add(state, 'scoutVehicle', 27.5, 8.5);
    runTicks(state, 2);
    state.units = state.units.filter((unit) => unit !== scout);
    const tank = add(state, 'mainTank', 8.5, 8.5);
    fall(state, office);
    tick(state);
    tick(state, [attack(barracks.id, tank)]);
    expect(state.events).toEqual([
      { type: 'targetGaveUp', id: barracks.id, faction: 'blue', x: 31, y: 9 },
    ]);
    expect(tank.order).toBeNull();
  });

  it('still lets a repair bot take over one of its buildings', () => {
    const { state, office } = city();
    const plant = build(state, 'fuelPlant', 20, 8);
    const bot = add(state, 'repairBot', 19.4, 8.5);
    fall(state, office);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: plant.id }]);
    runTicks(state, secondsToTicks(VALUES.hijack.time) + 5);
    expect(plant.faction).toBe('blue');
  });
});

describe('wildlife and a side that gave up (AC-WAR-011.6)', () => {
  it('has a pack let go of its units, and go for those of the player instead', () => {
    const { state, office } = city();
    const beast = add(state, 'tamedBeast', 14.5, 18.5, 'green');
    beast.health = 1e6;
    const pack = sendPack(state, { x: 10, y: 20 }, 4);
    for (let i = 0; i < 200 && beast.health >= 1e6; i++) tick(state);
    expect(pack.targetId).toBe(beast.id);
    fall(state, office);
    // Bites of the tick of the fall still counted.
    const before = beast.health;
    runTicks(state, 50);
    expect(beast.health).toBeGreaterThanOrEqual(before);
    expect(pack.targetId).toBeNull();
    const tank = add(state, 'mainTank', 25.5, 18.5);
    runTicks(state, 200);
    expect(tank.health).toBeLessThan(VALUES.units.mainTank.health);
    expect(beast.health).toBeGreaterThanOrEqual(before);
  });

  it('has a pack no longer turn on one of its units that shot at it', () => {
    const { state, office } = city();
    const squad = add(state, 'rifleInfantry', 14.5, 18.5, 'green');
    const pack = sendPack(state, { x: 10, y: 20 }, 4);
    pack.attacker = { id: squad.id, tick: state.tick };
    fall(state, office);
    expect(pack.attacker).toBeNull();
  });

  it('has a slab calm down, and not mind who gave up', () => {
    const { state, office } = city();
    const slab = add(state, 'slab', 20.5, 8.5, 'wildlife');
    const beast = add(state, 'tamedBeast', 22, 8.5, 'green');
    beast.health = slab.health = 1e6;
    runTicks(state, 40);
    expect(slab.grazing?.mood).toBe('provoked');
    fall(state, office);
    const before = beast.health;
    runTicks(state, secondsToTicks(VALUES.slabs.patience + 20));
    expect(beast.health).toBeGreaterThanOrEqual(before);
    expect(slab.grazing?.mood).toBe('calm');
  });
});
