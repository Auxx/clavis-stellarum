import { describe, expect, it } from 'vitest';
import { distanceToBuilding, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { factionFuel } from '../economy/fuel';
import { type Faction, FACTIONS } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { addGuard, addGuardGroup } from '../testing/guards';
import { ROWS } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { type Garrison, heldBy } from '../scenarios/encirclement';
import { sendFromEdge } from '../story/reinforcements';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee, isRevealed } from '../vision';
import { buildingsOfOutpost } from './guards';
import { sendRaidFromEdge, sendRaidFromOutpost } from './raids';

const FINISHED = { finished: true } as const;
const SQUADS = { rifleInfantry: 2, rocketInfantry: 1, mainTank: 1 };
const LIMITS = { alertRange: 6, chaseLimit: 9 };

/** An open map on which each faction sees only what its own can see, unless it is uncovered. */
function start({ covered = true, raidFaction }: { covered?: boolean; raidFaction?: Faction } = {}) {
  return createMission({
    scenario: {
      name: 'opponents',
      map: { name: 'opponents', rows: ROWS },
      units: [],
      uncovered: !covered,
      ...(raidFaction ? { raidFaction, raidTargets: [{ building: 'any' }] } : {}),
    },
    seed: 1,
  });
}

const of = ({ units }: MissionState, faction: Faction): Unit[] =>
  units.filter((unit) => unit.faction === faction);

describe('a third faction (D-53.1)', () => {
  it('has its own substrate, water and fuel', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'green', 40, 5, FINISHED);
    placeBuilding(state, 'barracks', 'red', 40, 15, FINISHED);
    expect(factionFuel(state, 'green').production).toBe(VALUES.buildings.fuelPlant.fuelProduced);
    expect(factionFuel(state, 'red').production).toBe(0);
    state.resources.green.substrate += 100;
    expect(state.resources.red.substrate).toBe(state.resources.green.substrate - 100);
    const before = state.resources.red.water;
    placeBuilding(state, 'waterPump', 'green', 30, 10, FINISHED);
    placeBuilding(state, 'fuelPlant', 'green', 43, 5, FINISHED);
    runTicks(state, secondsToTicks(20));
    expect(state.resources.green.water).toBeGreaterThan(before);
    expect(state.resources.red.water).toBe(before);
  });

  it('sees for itself alone', () => {
    const state = start();
    const scout = createUnit(state, 'scoutVehicle', 'green', 20.5, 12.5);
    const other = createUnit(state, 'harvester', 'red', 22.5, 12.5);
    tick(state);
    expect(isRevealed(state, 'green', { x: 20, y: 12 })).toBe(true);
    expect(isRevealed(state, 'blue', { x: 20, y: 12 })).toBe(false);
    expect(canSee(state, 'green', other)).toBe(true);
    expect(canSee(state, 'blue', scout)).toBe(false);
  });

  it('is an enemy of both others', () => {
    for (const enemy of FACTIONS.filter((faction) => faction !== 'green')) {
      const state = start();
      const green = createUnit(state, 'mainTank', 'green', 20.5, 12.5);
      const tank = createUnit(state, 'mainTank', enemy, 23.5, 12.5);
      runTicks(state, secondsToTicks(5));
      for (const { type, health } of [green, tank]) {
        expect(health, enemy).toBeLessThan(VALUES.units[type].health);
      }
    }
  });
});

describe("guards of any faction's (AC-MIS-002.5, D-53.1)", () => {
  it('attack whoever their own faction sees near, and leave their own alone', () => {
    const state = start();
    const group = addGuardGroup(state, 'jungle', { x: 40.5, y: 12.5 }, LIMITS, 'green');
    const guard = addGuard(state, group, 'mainTank', 40.5, 12.5);
    createUnit(state, 'harvester', 'green', 38.5, 12.5);
    runTicks(state, 5);
    expect(guard.order).toBeNull();
    const intruder = createUnit(state, 'harvester', 'red', 36.5, 12.5);
    runTicks(state, 2);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
  });

  it('go after who damages a building of theirs, and not after who damages one of another', () => {
    // A blue unit out of the alert range of both hits one of the two.
    const hit = (faction: 'red' | 'green') => {
      const state = start({ covered: false });
      const place = { x: 40.5, y: 12.5 };
      const green = addGuardGroup(state, 'jungle', place, LIMITS, 'green');
      const red = addGuardGroup(state, 'outpost', place, LIMITS, 'red');
      const target = placeBuilding(state, 'fuelPlant', faction, 33, 12, FINISHED);
      const attacker = createUnit(state, 'mainTank', 'blue', 32.5, 13.5);
      const isAfter = () => [green, red].map(({ targetIds }) => targetIds.includes(attacker.id));
      expect(target.health).toBeGreaterThan(0);
      runTicks(state, 5);
      return isAfter();
    };
    expect(hit('green')).toEqual([true, false]);
    expect(hit('red')).toEqual([false, true]);
  });

  it('of two opponents fight each other when they meet', () => {
    const state = start();
    const red = addGuardGroup(state, 'outpost', { x: 24.5, y: 12.5 }, LIMITS, 'red');
    const green = addGuardGroup(state, 'jungle', { x: 30.5, y: 12.5 }, LIMITS, 'green');
    const guards = [
      addGuard(state, red, 'mainTank', 24.5, 12.5),
      addGuard(state, green, 'mainTank', 30.5, 12.5),
    ];
    tick(state);
    expect(red.targetIds).toEqual([guards[1]?.id]);
    expect(green.targetIds).toEqual([guards[0]?.id]);
    runTicks(state, secondsToTicks(5));
    for (const { health } of guards) expect(health).toBeLessThan(VALUES.units.mainTank.health);
  });
});

describe('a place that an opponent holds', () => {
  it('has its buildings, guards and group of the faction that is asked for, or red', () => {
    const garrison: Garrison = {
      name: 'pump',
      middle: { x: 10, y: 5 },
      range: LIMITS,
      buildings: [['waterPump', 9, 4]],
      guards: [['mainTank', 12, 5]],
    };
    const whose = (held: ReturnType<typeof heldBy>) =>
      [...held.units, ...held.buildings, ...held.guardGroups].map(({ faction }) => faction);
    expect(whose(heldBy([garrison], { x: 1, y: 1 }, 'green'))).toEqual(Array(3).fill('green'));
    expect(whose(heldBy([garrison], { x: 1, y: 1 }))).toEqual(Array(3).fill('red'));
  });
});

describe("raids of any faction's (REQ-MIS-002, D-53.1)", () => {
  it('come in from the edge', () => {
    const state = start();
    const camp = placeBuilding(state, 'campCentre', 'blue', 5, 11, FINISHED);
    const targets = [{ building: 'any' }] as const;
    const raid = { number: 1, units: SQUADS, edge: 'east', at: camp, targets } as const;
    sendRaidFromEdge(state, { ...raid, faction: 'green' });
    // The outermost tiles of the map are rock.
    state.blocked.tiles.fill(0);
    tick(state);
    expect(of(state, 'green')).toHaveLength(4);
    expect(of(state, 'red')).toEqual([]);
    expect(state.raids.active).toMatchObject([{ faction: 'green', targetId: camp.id }]);
    runTicks(state, secondsToTicks(60));
    expect(camp.health).toBeLessThan(VALUES.buildings.campCentre.health);
  });

  it('come out of the buildings of an outpost, and not those of another faction near it', () => {
    const state = start();
    const place = { x: 45.5, y: 12.5 };
    placeBuilding(state, 'fuelPlant', 'blue', 5, 11, FINISHED);
    addGuardGroup(state, 'outpost', place, LIMITS, 'red');
    addGuardGroup(state, 'jungle', place, LIMITS, 'green');
    const red = placeBuilding(state, 'barracks', 'red', 44, 8, FINISHED);
    const green = placeBuilding(state, 'barracks', 'green', 44, 15, FINISHED);
    expect(buildingsOfOutpost(state, 'jungle')).toEqual([green]);
    expect(buildingsOfOutpost(state, 'outpost')).toEqual([red]);
    sendRaidFromOutpost(state, {
      number: 1,
      units: { rifleInfantry: 1, rocketInfantry: 0, mainTank: 0 },
      outpost: 'jungle',
      at: { x: 5, y: 12 },
      targets: [{ building: 'any' }],
    });
    tick(state);
    const [raider] = of(state, 'green');
    expect(raider && distanceToBuilding(green, raider)).toBeLessThan(2);
    expect(of(state, 'red')).toEqual([]);
  });

  it('come by the timer, for the faction that the mission says', () => {
    const state = start({ raidFaction: 'green' });
    placeBuilding(state, 'fuelPlant', 'blue', 5, 11, FINISHED);
    for (const [faction, y] of [
      ['red', 5],
      ['green', 14],
    ] as const) {
      placeBuilding(state, 'barracks', faction, 44, y, FINISHED);
      placeBuilding(state, 'vehicleFactory', faction, 48, y, FINISHED);
    }
    state.raids.nextTick = 1;
    tick(state);
    expect(state.raids.active).toMatchObject([{ faction: 'green' }]);
    expect(of(state, 'green').length).toBeGreaterThan(0);
    expect(of(state, 'red')).toEqual([]);
  });

  it('head by the timer for the target nearest to the camp of that faction (AC-MIS-002.3)', () => {
    const state = start({ raidFaction: 'green' });
    // Red's camp is in the north, and green's in the south.
    placeBuilding(state, 'campCentre', 'red', 28, 2, FINISHED);
    placeBuilding(state, 'campCentre', 'green', 28, 19, FINISHED);
    placeBuilding(state, 'barracks', 'green', 33, 19, FINISHED);
    placeBuilding(state, 'fuelPlant', 'blue', 5, 2, FINISHED);
    const south = placeBuilding(state, 'fuelPlant', 'blue', 5, 20, FINISHED);
    state.raids.nextTick = 1;
    tick(state);
    expect(state.raids.active).toMatchObject([{ targetId: south.id }]);
  });

  it('are made of units with a target that arrive at the edge', () => {
    const state = start();
    const camp = placeBuilding(state, 'campCentre', 'blue', 5, 11, FINISHED);
    state.blocked.tiles.fill(0);
    const to = { x: 5, y: 12 };
    const units = ['mainTank'] as const;
    sendFromEdge(state, { faction: 'green', units, edge: 'east', to, target: camp.id });
    tick(state);
    expect(state.raids.active).toMatchObject([{ faction: 'green', targetId: camp.id }]);
  });
});
