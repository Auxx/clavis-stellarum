import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import type { ScenarioUnit } from '../scenarios/scenario';
import { stopHarvesting } from '../economy/harvesting';
import { sendFromEdge } from '../story/reinforcements';
import { addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type RaidForce, type UnitType, VALUES } from '../values';
import { sendRaidFromEdge, sendRaidFromOutpost } from './raids';

/** 40 x 24 open tiles. The player is in the west, and the raiders come from the east. */
const ROWS = Array.from({ length: 24 }, (_, y) => (y === 12 ? 'B' : '.') + '.'.repeat(39));
const NOBODY: RaidForce = { rifleInfantry: 0, rocketInfantry: 0, mainTank: 0 };
const FINISHED = { finished: true } as const;

const greens = ({ units }: MissionState, type?: UnitType): Unit[] =>
  units.filter((unit) => unit.faction === 'green' && (!type || unit.type === type));

/** A plant of the player's in the west, which hardly falls. */
function setUp() {
  const state = missionOn(...ROWS);
  const plant = placeBuilding(state, 'fuelPlant', 'blue', 3, 11, FINISHED);
  plant.health = 1e6;
  return { state, plant };
}

/** Sends a raid of Shinsei's from the east, and returns its units. */
function send(state: MissionState, at: Building, units: Partial<RaidForce>): Unit[] {
  const targets = [{ building: 'any' }] as const;
  const force = { ...NOBODY, ...units };
  sendRaidFromEdge(state, { number: 1, units: force, edge: 'east', faction: 'green', at, targets });
  // Out of sight for once, because everybody sees the whole of this map.
  for (const { entry } of state.raids.active) if (entry) entry.waited = 1e6;
  tick(state);
  return greens(state);
}

describe('tamed beasts in a raid (REQ-UNT-015)', () => {
  it('come with the other units of Shinsei', () => {
    const { state, plant } = setUp();
    const raiders = send(state, plant, { augmentedTrooper: 2, tamedBeast: 3, chimera: 1 });
    const types = raiders.map(({ type }) => type).sort();
    expect(types).toEqual([
      'augmentedTrooper',
      'augmentedTrooper',
      'chimera',
      'tamedBeast',
      'tamedBeast',
      'tamedBeast',
    ]);
  });

  it('bite what they are given, and leave alone what is out of reach on the way', () => {
    const { state, plant } = setUp();
    const aside = createUnit(state, 'harvester', 'blue', 20.5, 4.5);
    stopHarvesting(aside);
    send(state, plant, { tamedBeast: 2 });
    runTicks(state, secondsToTicks(20));
    expect(plant.health).toBeLessThan(1e6);
    expect(aside.health).toBe(VALUES.units.harvester.health);
    expect(state.raids.active).toMatchObject([{ targetId: plant.id }]);
  });

  it('bite what is in reach on the way, and then go on', () => {
    const { state, plant } = setUp();
    const [beast] = send(state, plant, { tamedBeast: 1 }) as [Unit];
    runTicks(state, secondsToTicks(2));
    const passer = createUnit(state, 'rifleInfantry', 'blue', beast.x - 1.5, beast.y);
    beast.health = 1e6;
    let bitten = 0;
    while (passer.health > 0) {
      tick(state);
      if (beast.targetId === passer.id) bitten++;
      expect(state.tick).toBeLessThan(secondsToTicks(30));
    }
    expect(bitten).toBeGreaterThan(0);
    expect(plant.health).toBe(1e6);
    runTicks(state, secondsToTicks(20));
    expect(plant.health).toBeLessThan(1e6);
  });

  it('go round walls, and bite none in passing (D-33.21)', () => {
    const { state, plant } = setUp();
    const walls = Array.from({ length: 22 }, (_, y) =>
      placeBuilding(state, 'wall', 'blue', 15, y, FINISHED),
    );
    const beasts = send(state, plant, { tamedBeast: 3 });
    runTicks(state, secondsToTicks(30));
    expect(plant.health).toBeLessThan(1e6);
    for (const { x } of beasts) expect(x).toBeLessThan(15);
    for (const { health } of walls) expect(health).toBe(VALUES.buildings.wall.health);
  });

  it("don't wait for each other, as a pack does", () => {
    const { state, plant } = setUp();
    const [first, last] = send(state, plant, { tamedBeast: 2 }) as [Unit, Unit];
    // Far behind the other.
    first.x = first.prevX = 25;
    last.x = last.prevX = 38;
    const start = first.x;
    runTicks(state, secondsToTicks(4));
    const { speed } = VALUES.units.tamedBeast;
    expect(start - first.x).toBeGreaterThan(speed * 4 * 0.85);
  });

  it('come out of a barracks of Shinsei, but a chimera does not', () => {
    const state = missionOn(...ROWS);
    placeBuilding(state, 'fuelPlant', 'blue', 3, 11, FINISHED);
    const range = { alertRange: 6, chaseLimit: 9 };
    addGuardGroup(state, 'jungle', { x: 30.5, y: 12.5 }, range, 'green');
    placeBuilding(state, 'barracks', 'green', 30, 12, FINISHED);
    sendRaidFromOutpost(state, {
      number: 1,
      units: { ...NOBODY, augmentedTrooper: 1, tamedBeast: 1, chimera: 1 },
      outpost: 'jungle',
      at: { x: 3, y: 12 },
      targets: [{ building: 'any' }],
    });
    runTicks(state, secondsToTicks(5));
    expect(
      greens(state)
        .map(({ type }) => type)
        .sort(),
    ).toEqual(['augmentedTrooper', 'tamedBeast']);
    expect(state.raids.active).toMatchObject([{ waiting: [] }]);
  });
});

describe('a second chimera of a side (AC-UNT-016.1, D-8.7)', () => {
  it('never comes in the same raid', () => {
    const { state, plant } = setUp();
    send(state, plant, { chimera: 2, tamedBeast: 1 });
    runTicks(state, 20);
    expect(greens(state, 'chimera')).toHaveLength(1);
    expect(greens(state, 'tamedBeast')).toHaveLength(1);
    expect(state.raids.active).toMatchObject([{ waiting: [] }]);
  });

  it('never comes in a later raid or with reinforcements while the first is alive', () => {
    const { state, plant } = setUp();
    const [first] = send(state, plant, { chimera: 1 }) as [Unit];
    send(state, plant, { chimera: 1, tamedBeast: 1 });
    sendFromEdge(state, { faction: 'green', units: ['chimera'], edge: 'east', to: first });
    for (const arrival of state.arrivals) arrival.waited = 1e6;
    runTicks(state, 20);
    expect(greens(state, 'chimera')).toEqual([first]);
    expect(greens(state, 'tamedBeast')).toHaveLength(1);
    expect(state.arrivals).toEqual([]);
  });

  it('may come once the first is gone, and to another side at any time', () => {
    const { state, plant } = setUp();
    const [first] = send(state, plant, { chimera: 1 }) as [Unit];
    createUnit(state, 'chimera', 'red', 20.5, 2.5);
    first.health = 0;
    tick(state);
    send(state, plant, { chimera: 1 });
    expect(greens(state, 'chimera')).toHaveLength(1);
    expect(greens(state, 'chimera')).not.toContain(first);
  });

  it('is refused at the start of a mission', () => {
    const start = (units: ScenarioUnit[]) =>
      createMission({
        scenario: { name: 'two', map: { name: 'two', rows: ROWS }, units },
        seed: 1,
      });
    const chimera = { type: 'chimera', faction: 'green', dx: 5, dy: 0 } as const;
    const second = { ...chimera, dx: 12 };
    expect(() => start([chimera, second])).toThrow(/green has two showpieces/);
    expect(start([chimera, { ...second, faction: 'red' }]).units).toHaveLength(2);
  });
});

describe('a raid with last targets (AC-WAR-003.6)', () => {
  it('goes on to what is nearest to the building that fell last, and at the end to a last target', () => {
    const state = missionOn(...ROWS);
    const place = (type: 'clinic' | 'market' | 'bar' | 'dispatchTower' | 'workshop', x: number) => {
      const building = placeBuilding(state, type, 'blue', x, 11, FINISHED);
      building.health = 1e6;
      return building;
    };
    // From the clinic, the workshop is nearer than the bar. From the market, the bar is.
    const clinic = place('clinic', 14);
    const market = place('market', 17);
    const bar = place('bar', 21);
    const workshop = place('workshop', 9);
    const tower = place('dispatchTower', 2);
    const cityTypes = ['clinic', 'market', 'bar', 'workshop'] as const;
    sendRaidFromEdge(state, {
      number: 1,
      units: { ...NOBODY, tamedBeast: 1 },
      edge: 'east',
      faction: 'green',
      at: clinic,
      targets: cityTypes.map((building) => ({ building })),
      lastTargets: [{ building: 'dispatchTower' }],
    });
    for (const { entry } of state.raids.active) if (entry) entry.waited = 1e6;
    tick(state);
    for (const unit of greens(state)) unit.health = 1e6;
    const order = [];
    for (const target of [clinic, market, bar, workshop]) {
      order.push(state.raids.active[0]?.targetId);
      target.health = 0;
      runTicks(state, 2);
    }
    order.push(state.raids.active[0]?.targetId);
    expect(order).toEqual([clinic, market, bar, workshop, tower].map(({ id }) => id));
  });
});
