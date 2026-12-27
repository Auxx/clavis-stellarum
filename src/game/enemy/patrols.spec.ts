import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { orderAttack } from '../combat/attack';
import { announceFlare, isFlareOn } from '../economy/flares';
import { isInShelter } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';
import { distance } from '../map/map-checks';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Point, type Unit } from '../units/unit';
import { VALUES } from '../values';

/** 60 x 30 tiles of open ground, with `B` in the bottom left corner and a rock overhang. */
const ROWS = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 60 }, (_, x) => {
    if (x === 0 || y === 0 || x === 59 || y === 29) return '#';
    if (x >= 28 && x < 32 && (y === 9 || y === 10)) return '#';
    if ((x === 32 && y === 10) || (x > 28 && x < 33 && y === 11)) return 'h';
    return x === 2 && y === 27 ? 'B' : '.';
  }).join(''),
);
const START = { x: 2, y: 27 };
const fromStart = (x: number, y: number) => ({ dx: x - START.x, dy: y - START.y });

/** A ring of 24 by 12 tiles, clockwise from its top-left corner. */
const CORNERS = [
  [18, 6],
  [42, 6],
  [42, 18],
  [18, 18],
] as const;
const WAY = CORNERS.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
const RANGE = VALUES.collateral.patrol;

const SCENARIO: Scenario = {
  name: 'patrol',
  map: {
    name: 'Patrol',
    rows: ROWS,
    objects: [{ kind: 'overhang', x: 28, y: 9 }],
  },
  units: [
    { type: 'scoutVehicle', faction: 'red', guard: 'patrol', ...fromStart(18, 6) },
    { type: 'rifleInfantry', faction: 'red', guard: 'patrol', ...fromStart(18, 7) },
    { type: 'rocketInfantry', faction: 'red', guard: 'patrol', ...fromStart(17, 6) },
  ],
  guardGroups: [
    {
      name: 'patrol',
      ...fromStart(18, 6),
      ...RANGE,
      way: CORNERS.map(([x, y]) => fromStart(x, y)),
    },
  ],
  flares: 'announced',
  flaresHurtUnits: true,
};

function start(changes: Partial<Scenario> = {}): MissionState {
  return createMission({ scenario: { ...SCENARIO, ...changes }, seed: 1 });
}
const guardsOf = (state: MissionState) => state.units.filter(({ guardPost }) => guardPost);
const groupOf = (state: MissionState) => {
  const [group] = state.guardGroups;
  if (!group?.patrol) throw new Error('no patrol');
  return { ...group, patrol: group.patrol };
};

/** How far a point is from the ring. */
function fromWay({ x, y }: Point): number {
  const outside = Math.hypot(Math.max(18.5 - x, x - 42.5, 0), Math.max(6.5 - y, y - 18.5, 0));
  if (outside > 0) return outside;
  return Math.min(x - 18.5, 42.5 - x, y - 6.5, 18.5 - y);
}

/** Runs until the patrol is on its way along the bottom, so that it is far from its start. */
function alongTheBottom(): MissionState {
  const state = start();
  const isThere = () => guardsOf(state).every(({ x, y }) => y > 16 && x < 34 && x > 26);
  for (let i = 0; i < 2000 && !isThere(); i++) tick(state);
  expect(isThere()).toBe(true);
  return state;
}

describe('a patrol on its way (AC-WAR-004.2)', () => {
  it('goes from place to place, round and round', () => {
    const state = start();
    const reached: number[] = [];
    for (let i = 0; i < secondsToTicks(130); i++) {
      tick(state);
      const at = WAY.findIndex((place) => guardsOf(state).some((one) => distance(one, place) < 2));
      if (at >= 0 && reached.at(-1) !== at) reached.push(at);
    }
    // At the start it is at the first.
    expect(reached.slice(0, 8)).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
  });

  it('stays together and near its way, although the scout is more than twice as fast', () => {
    const state = start();
    for (let i = 0; i < secondsToTicks(100); i++) {
      tick(state);
      const guards = guardsOf(state);
      for (const one of guards) {
        expect(fromWay(one)).toBeLessThan(3.5);
        for (const other of guards) {
          expect(distance(one, other)).toBeLessThan(VALUES.patrols.spread + 1.5);
        }
      }
    }
  });

  it('goes on when only one of them is left, and does nothing when nobody is', () => {
    const state = start();
    const [scout, ...others] = guardsOf(state);
    for (const one of others) one.health = 0;
    runTicks(state, secondsToTicks(10));
    expect((scout as Unit).x).toBeGreaterThan(30);
    (scout as Unit).health = 0;
    runTicks(state, 5);
    expect(guardsOf(state)).toEqual([]);
    expect(Number.isFinite(groupOf(state).x)).toBe(true);
  });

  it('is measured from where it is, and not from where it began', () => {
    const state = alongTheBottom();
    const group = groupOf(state);
    expect(group.y).toBeCloseTo(18.5);
    expect(group.x).toBeGreaterThan(26);
    // At its start, nobody notices anything any more.
    const passing = createUnit(state, 'harvester', 'blue', 18.5, 6.5);
    tick(state);
    expect(groupOf(state).targetIds).toEqual([]);
    passing.health = 0;
    const near = createUnit(state, 'harvester', 'blue', group.x, group.y + RANGE.alertRange - 0.5);
    tick(state);
    expect(groupOf(state).targetIds).toEqual([near.id]);
    for (const guard of guardsOf(state)) {
      expect(guard.order).toMatchObject({ type: 'attack', targetId: near.id });
    }
  });

  it('passes a place that somebody has built on', () => {
    const state = start();
    placeBuilding(state, 'campCentre', 'blue', 41, 5, { finished: true });
    const nexts = new Set<number>();
    for (let i = 0; i < secondsToTicks(70); i++) {
      tick(state);
      nexts.add(groupOf(state).patrol.next);
    }
    expect(nexts.size).toBe(WAY.length);
  });

  it('needs a way of two places', () => {
    const [group] = SCENARIO.guardGroups ?? [];
    const short = { ...group, way: [fromStart(18, 6)] } as NonNullable<typeof group>;
    expect(() => start({ guardGroups: [short] })).toThrow(/needs two places/);
  });
});

describe('a patrol and an intruder (AC-WAR-004.2)', () => {
  const tough = (unit: Unit) => (unit.health = 1e6);

  it('gives up beyond its limit from where it left its way, however far it is led', () => {
    const state = alongTheBottom();
    const { x, y } = groupOf(state);
    const intruder = createUnit(state, 'harvester', 'blue', x, y + RANGE.alertRange - 1);
    tick(state);
    expect(groupOf(state).targetIds).toEqual([intruder.id]);
    // Away from the way, nearly as fast as the scout.
    let led = 0;
    while (groupOf(state).targetIds.length > 0) {
      tough(intruder);
      intruder.y = intruder.prevY = Math.min(27.9, intruder.y + 0.1);
      tick(state);
      led = Math.max(led, ...guardsOf(state).map(fromWay));
    }
    expect(distance(intruder, { x, y })).toBeGreaterThan(RANGE.chaseLimit);
    expect(led).toBeGreaterThan(2);
    expect(led).toBeLessThan(RANGE.chaseLimit);
    // It isn't after them any more, although they still see it.
    runTicks(state, secondsToTicks(6));
    expect(groupOf(state).targetIds).toEqual([]);
    for (const guard of guardsOf(state)) expect(fromWay(guard)).toBeLessThan(3.5);
  });

  it('goes on with its way at the nearest place, and in the same direction', () => {
    const state = alongTheBottom();
    const { x, y } = groupOf(state);
    const intruder = createUnit(state, 'harvester', 'blue', x + 1, y + 5);
    for (let i = 0; i < secondsToTicks(8); i++) {
      tough(intruder);
      intruder.y = intruder.prevY = Math.min(y + 8.5, intruder.y + 0.1);
      tick(state);
    }
    const [, rifle] = guardsOf(state) as [Unit, Unit];
    expect(fromWay(rifle)).toBeGreaterThan(1);
    // While it is after somebody, its middle stays.
    expect(groupOf(state)).toMatchObject({ x, y });
    intruder.health = 0;
    const seen: number[] = [];
    for (let i = 0; i < secondsToTicks(8); i++) {
      tick(state);
      if (fromWay(rifle) < 1.5) seen.push(rifle.x);
    }
    expect(seen.length).toBeGreaterThan(0);
    // Back on the bottom, and west as before.
    expect(Math.abs((seen[0] as number) - x)).toBeLessThan(6);
    expect(seen.at(-1)).toBeLessThan(seen[0] as number);
  });

  it('goes after whoever fires at one of them from beyond what they notice', () => {
    const state = alongTheBottom();
    const { x, y } = groupOf(state);
    const [scout] = guardsOf(state) as [Unit];
    // One of them strays towards it.
    scout.x = scout.prevX = x;
    scout.y = scout.prevY = y + 1.5;
    const shooter = createUnit(state, 'mainTank', 'blue', x, y + RANGE.alertRange + 0.8);
    orderAttack(state, shooter, scout);
    expect(distance(shooter, groupOf(state))).toBeGreaterThan(RANGE.alertRange);
    runTicks(state, 2);
    expect(scout.health).toBeLessThan(VALUES.units.scoutVehicle.health);
    expect(groupOf(state).targetIds).toEqual([shooter.id]);
  });

  it('has nothing to do with a building that it passes', () => {
    const state = alongTheBottom();
    const { x, y } = groupOf(state);
    const plant = placeBuilding(state, 'fuelPlant', 'red', Math.floor(x), Math.floor(y) + 7, {
      finished: true,
    });
    const shooter = createUnit(state, 'mainTank', 'blue', x, y + RANGE.chaseLimit - 0.2);
    tick(state);
    orderAttack(state, shooter, plant);
    runTicks(state, 2);
    expect(plant.health).toBeLessThan(VALUES.buildings.fuelPlant.health);
    expect(groupOf(state).targetIds).toEqual([]);
  });
});

describe('a patrol and a flare (AC-WAR-004.6)', () => {
  it('waits in the shade from the announcement on, unhurt, and then goes on', () => {
    const state = start();
    runTicks(state, secondsToTicks(6));
    announceFlare(state);
    while (!isFlareOn(state)) tick(state);
    for (const guard of guardsOf(state)) expect(isInShelter(state.map, guard)).toBe(true);
    while (isFlareOn(state)) tick(state);
    for (const { type, health } of guardsOf(state)) expect(health).toBe(VALUES.units[type].health);
    runTicks(state, secondsToTicks(8));
    for (const guard of guardsOf(state)) expect(fromWay(guard)).toBeLessThan(2.5);
    const { x } = groupOf(state);
    runTicks(state, secondsToTicks(2));
    expect(groupOf(state).x).toBeGreaterThan(x);
  });

  it('has everybody right in the shade, wherever it is when the flare is announced', () => {
    for (let seconds = 0; seconds < 60; seconds += 3) {
      const state = start();
      runTicks(state, secondsToTicks(seconds));
      announceFlare(state);
      while (!isFlareOn(state)) tick(state);
      while (isFlareOn(state)) tick(state);
      for (const { type, health } of guardsOf(state)) {
        expect(health, `${type}, ${seconds}`).toBe(VALUES.units[type].health);
      }
    }
  });

  it('goes into the shade from a place right beside it', () => {
    const state = start();
    runTicks(state, secondsToTicks(6));
    announceFlare(state);
    runTicks(state, secondsToTicks(12));
    const [, rifle] = guardsOf(state) as [Unit, Unit];
    // It has stopped too early, less than a tile from its place.
    const { x, y } = rifle.guardPost as Point;
    rifle.x = rifle.prevX = x;
    rifle.y = rifle.prevY = y + 0.8;
    rifle.travel = rifle.order = null;
    rifle.hold = { x: rifle.x, y: rifle.y };
    expect(isInShelter(state.map, rifle)).toBe(false);
    runTicks(state, secondsToTicks(3));
    expect(isInShelter(state.map, rifle)).toBe(true);
  });

  it('defends itself on the way back from there, wherever it is attacked from', () => {
    const state = start();
    runTicks(state, secondsToTicks(6));
    announceFlare(state);
    while (!isFlareOn(state)) tick(state);
    while (isFlareOn(state)) tick(state);
    // As if the shade was further from the way.
    for (const guard of guardsOf(state)) guard.y = guard.prevY += 5;
    const [, , rocket] = guardsOf(state) as [Unit, Unit, Unit];
    const shooter = createUnit(state, 'mainTank', 'blue', rocket.x, rocket.y + 4);
    orderAttack(state, shooter, rocket);
    runTicks(state, 3);
    expect(groupOf(state).targetIds).toEqual([shooter.id]);
  });

  it('defends itself there', () => {
    const state = start();
    runTicks(state, secondsToTicks(6));
    announceFlare(state);
    while (!isFlareOn(state)) tick(state);
    const { x, y } = groupOf(state);
    const intruder = createUnit(state, 'mainTank', 'blue', x, y + RANGE.alertRange - 1);
    tick(state);
    expect(groupOf(state).targetIds).toEqual([intruder.id]);
  });

  it('does not stop for a flare that hurts nobody', () => {
    const state = start({ flaresHurtUnits: false });
    announceFlare(state);
    runTicks(state, secondsToTicks(10));
    expect(groupOf(state).patrol.doing).toBe('walking');
  });
});
