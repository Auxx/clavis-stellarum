import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { happenedNow } from '../testing/story';
import { fullHealthOf } from '../bonuses';
import { createUnit, type Point, type Unit } from '../units/unit';
import { mutate } from '../units/living';
import { type UnitType, VALUES } from '../values';
import { changeSides } from '../vision';
import { type GardenWay, gardensGoal, gardenTriggers } from './gardens';
import { SCRIPTS } from './script';

const NESTS = [
  { x: 28, y: 3 },
  { x: 28, y: 26 },
] as const;

/** 110 x 30 tiles of open ground with two nests. */
const ROWS = Array.from({ length: 30 }, (_, y) =>
  Array.from({ length: 110 }, (_, x) => {
    if (x === 0 || y === 0 || x === 109 || y === 29) return '#';
    if (NESTS.some((nest) => nest.x === x && nest.y === y)) return 'n';
    return x === 2 && y === 15 ? 'B' : '.';
  }).join(''),
);

const NAMES = ['first', 'second', 'third'] as const;
type Name = (typeof NAMES)[number];
/** The middles of the three gardens and of the last place, from the player's side to the city. */
const MIDDLES = {
  first: { x: 15.5, y: 15.5 },
  second: { x: 42.5, y: 15.5 },
  third: { x: 69.5, y: 15.5 },
  city: { x: 96.5, y: 15.5 },
} as const;

const WAY: GardenWay = {
  faction: 'green',
  gardens: NAMES.map((name) => ({ name, nests: NESTS })),
  last: 'city',
};

const { guards: LIMITS, takenWithin, packs } = VALUES.throughTheGardens;

interface Setup {
  state: MissionState;
  clinics: Record<keyof typeof MIDDLES, Building>;
}

function setUp(): Setup {
  SCRIPTS['test'] = {
    goals: [[gardensGoal(WAY)], [{ id: 'never', done: () => false }]],
    triggers: gardenTriggers(WAY),
    lost: () => false,
  };
  const state = createMission({
    scenario: {
      name: 'gardens',
      map: { name: 'gardens', rows: ROWS },
      units: [],
      uncovered: true,
      flares: 'announced',
      story: 'test',
    },
    seed: 1,
  });
  const clinicAt = (name: keyof typeof MIDDLES) => {
    const { x, y } = MIDDLES[name];
    addGuardGroup(state, name, MIDDLES[name], LIMITS, 'green');
    return placeBuilding(state, 'geneClinic', 'green', x + 1.5, y - 4.5, { finished: true });
  };
  const clinics = {
    first: clinicAt('first'),
    second: clinicAt('second'),
    third: clinicAt('third'),
    city: clinicAt('city'),
  };
  // Enough for all clinics, far from every place.
  placeBuilding(state, 'fuelPlant', 'green', 106, 2, { finished: true });
  placeBuilding(state, 'fuelPlant', 'green', 106, 26, { finished: true });
  return { state, clinics };
}

/** A camp centre of the player's, 2 by 2 or larger, whose middle is this far to the left of a garden's. */
function centreAt(state: MissionState, name: Name, away = 4, finished = true): Building {
  const { size } = VALUES.buildings.campCentre;
  const { x, y } = MIDDLES[name];
  return placeBuilding(
    state,
    'campCentre',
    'blue',
    x - away - size.width / 2,
    y - size.height / 2,
    { finished },
  );
}

const lose = ({ state, clinics }: Setup, ...names: Name[]): void => {
  for (const name of names) clinics[name].health = 0;
  tick(state);
};
const goal = (state: MissionState) => state.story?.goals[0];
const count = (state: MissionState) => goal(state)?.count?.now;
const guardAt = (state: MissionState, name: Name, type: UnitType, dx = 0, dy = 0): Unit => {
  const group = state.guardGroups.find((one) => one.name === name);
  if (!group) throw new Error('no group');
  return addGuard(state, group, type, group.x + dx, group.y + dy);
};
const groupOf = ({ guardPost }: Unit) => guardPost?.group;
const isAtPost = (guard: Unit) =>
  !guard.travel &&
  Math.hypot(guard.x - (guard.guardPost as Point).x, guard.y - (guard.guardPost as Point).y) < 0.5;
function runUntil(state: MissionState, isDone: () => boolean, seconds = 90): void {
  for (let i = 0; !isDone(); i++) {
    if (i > secondsToTicks(seconds)) throw new Error('it never happens');
    tick(state);
  }
}
const nippers = ({ units }: MissionState) => units.filter(({ type }) => type === 'nipper');

describe('the values of the gardens', () => {
  it('are those in values.md', () => {
    expect(VALUES.throughTheGardens).toEqual({
      guards: { alertRange: 8, chaseLimit: 12 },
      takenWithin: 8,
      packs: { delay: 40, sizes: [[5], [6], [5, 5]] },
    });
  });
});

describe('a garden that is taken (AC-WAR-013.4)', () => {
  it('needs its clinic lost first and then a camp centre', () => {
    const all = setUp();
    lose(all, 'first');
    expect(happenedNow(all.state)).toEqual(['firstClinicLost']);
    expect(count(all.state)).toBe(0);
    centreAt(all.state, 'first');
    tick(all.state);
    expect(happenedNow(all.state)).toEqual(['firstTaken']);
    expect(goal(all.state)?.count).toEqual({ now: 1, needed: 3 });
    runTicks(all.state, 5);
    expect(count(all.state)).toBe(1);
  });

  it('or the camp centre first and then the clinic', () => {
    const all = setUp();
    centreAt(all.state, 'first');
    runTicks(all.state, 3);
    expect(count(all.state)).toBe(0);
    lose(all, 'first');
    expect(happenedNow(all.state)).toEqual(['firstClinicLost', 'firstTaken']);
    expect(count(all.state)).toBe(1);
  });

  it('counts a clinic that is hijacked as lost', () => {
    const { state, clinics } = setUp();
    centreAt(state, 'first');
    changeSides(state, clinics.first, 'blue');
    tick(state);
    expect(happenedNow(state)).toEqual(['firstClinicLost', 'firstTaken']);
    // It is the player's now, and nothing changes when they lose it.
    clinics.first.health = 0;
    runTicks(state, 3);
    expect(count(state)).toBe(1);
  });

  it.each([
    [takenWithin, true],
    [takenWithin + 0.5, false],
  ])('measures from its middle to that of the camp centre: %s tiles, %s', (away, isTaken) => {
    const all = setUp();
    // Off the grid, which only the distance looks at.
    const centre = centreAt(all.state, 'first', 6);
    centre.x -= away - 6;
    lose(all, 'first');
    expect(count(all.state)).toBe(isTaken ? 1 : 0);
  });

  it("isn't taken by a camp centre that is still rising, or by one of anybody else", () => {
    const all = setUp();
    const rising = centreAt(all.state, 'first', 4, false);
    placeBuilding(all.state, 'campCentre', 'green', 16, 19, { finished: true });
    lose(all, 'first');
    expect(count(all.state)).toBe(0);
    rising.finished = true;
    tick(all.state);
    expect(count(all.state)).toBe(1);
  });

  it('stays taken when the camp centre is lost', () => {
    const all = setUp();
    const centre = centreAt(all.state, 'first');
    lose(all, 'first');
    centre.health = 0;
    runTicks(all.state, 5);
    expect(all.state.buildings).not.toContain(centre);
    expect(count(all.state)).toBe(1);
  });

  it('is not taken by a camp centre that was lost before the clinic', () => {
    const all = setUp();
    centreAt(all.state, 'first').health = 0;
    tick(all.state);
    lose(all, 'first');
    expect(count(all.state)).toBe(0);
  });
});

describe('the goal to take the gardens (AC-WAR-013.4)', () => {
  it('marks those that are not taken yet, and is done with the last, in any order', () => {
    const all = setUp();
    const { state } = all;
    const { first, second, third } = MIDDLES;
    tick(state);
    expect(goal(state)).toMatchObject({
      id: 'gardensTaken',
      place: first,
      otherPlaces: [second, third],
      count: { now: 0, needed: 3 },
    });
    centreAt(state, 'second');
    lose(all, 'second');
    expect(goal(state)).toMatchObject({ place: first, otherPlaces: [third], count: { now: 1 } });
    // A clinic alone doesn't take the mark away.
    lose(all, 'first');
    expect(goal(state)).toMatchObject({ place: first, otherPlaces: [third] });
    centreAt(state, 'first');
    centreAt(state, 'third');
    tick(state);
    expect(goal(state)).toMatchObject({ place: third, otherPlaces: [], done: false });
    lose(all, 'third');
    expect(goal(state)).toMatchObject({ done: true, count: { now: 3, needed: 3 } });
    expect(happenedNow(state)).toContain('gardensTaken');
  });
});

describe('where the guards of a garden fall back to (AC-WAR-013.6)', () => {
  it('is the next garden, when its clinic is destroyed or hijacked, with or without a camp there', () => {
    const all = setUp();
    const guard = guardAt(all.state, 'first', 'augmentedTrooper');
    const tank = guardAt(all.state, 'first', 'mainTank', 2);
    tick(all.state);
    expect(groupOf(guard)).toBe('first');
    lose(all, 'first');
    expect(groupOf(guard)).toBe('second');
    expect(groupOf(tank)).toBe('first');

    const { state, clinics } = setUp();
    const other = guardAt(state, 'second', 'tamedBeast');
    changeSides(state, clinics.second, 'blue');
    tick(state);
    expect(groupOf(other)).toBe('third');
  });

  it('is a garden further on, if that one has lost its clinic already', () => {
    const all = setUp();
    const guard = guardAt(all.state, 'first', 'augmentedTrooper');
    lose(all, 'second');
    lose(all, 'first');
    expect(groupOf(guard)).toBe('third');
  });

  it('is the city from the last one, whether its clinic stands or not', () => {
    const all = setUp();
    const guard = guardAt(all.state, 'third', 'augmentedTrooper');
    all.clinics.city.health = 0;
    lose(all, 'third');
    expect(groupOf(guard)).toBe('city');
    runUntil(all.state, () => isAtPost(guard));
  });

  it('is never back towards the player', () => {
    const all = setUp();
    const guard = guardAt(all.state, 'second', 'augmentedTrooper');
    lose(all, 'third');
    lose(all, 'second');
    expect(groupOf(guard)).toBe('city');
  });

  it('is the same place for two gardens that fall in one tick', () => {
    const all = setUp();
    const guards = [
      guardAt(all.state, 'first', 'augmentedTrooper'),
      guardAt(all.state, 'second', 'augmentedTrooper'),
    ];
    lose(all, 'first', 'second');
    expect(guards.map(groupOf)).toEqual(['third', 'third']);
    const [a, b] = guards.map(({ guardPost }) => guardPost as Point) as [Point, Point];
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.79);
  });

  it('is nowhere once the city has given up', () => {
    const { state, clinics } = setUp();
    const guard = guardAt(state, 'first', 'augmentedTrooper');
    state.gaveUp.push('green');
    changeSides(state, clinics.first, 'blue');
    runTicks(state, 3);
    expect(groupOf(guard)).toBe('first');
    expect(guard.travel).toBeNull();
  });
});

describe('the mutations of guards who fall back (AC-WAR-013.6, 013.7)', () => {
  const { lossPerMutation } = VALUES.living;

  /** A guard of the first garden, hit for a share of its health, whose garden falls. */
  function wounded(share: number, before?: (state: MissionState, guard: Unit) => void) {
    const all = setUp();
    const guard = guardAt(all.state, 'first', 'augmentedTrooper', -8, 5);
    before?.(all.state, guard);
    tick(all.state);
    guard.health -= fullHealthOf(all.state, guard) * share;
    lose(all, 'first');
    return { ...all, guard };
  }

  it('come at the next clinic for one that lost half of its health, and not on the way', () => {
    const { state, guard } = wounded(lossPerMutation + 0.01);
    runUntil(state, () => guard.x > 27);
    expect(guard.living).toMatchObject({ mutations: [], earned: 1 });
    // It has healed on the way.
    expect(guard.health).toBeGreaterThan(fullHealthOf(state, guard) * 0.6);
    runUntil(state, () => isAtPost(guard));
    runTicks(state, 2);
    expect(guard.living?.mutations).toHaveLength(1);
    expect(guard.living?.earned).toBe(0);
  });

  it("don't come for one that lost less", () => {
    const { state, guard } = wounded(lossPerMutation - 0.05);
    runUntil(state, () => isAtPost(guard));
    runTicks(state, 2);
    expect(guard.living).toMatchObject({ mutations: [], earned: 0 });
  });

  it('add to one from the start, but not to two', () => {
    const one = wounded(lossPerMutation + 0.01, (state, guard) =>
      mutate(state, guard, 'thickSkin'),
    );
    runUntil(one.state, () => isAtPost(one.guard));
    runTicks(one.state, 2);
    expect(one.guard.living?.mutations).toHaveLength(2);
    expect(one.guard.living?.mutations[0]).toBe('thickSkin');

    const two = wounded(lossPerMutation + 0.01, (state, guard) => {
      mutate(state, guard, 'thickSkin');
      mutate(state, guard, 'quickLegs');
    });
    runUntil(two.state, () => isAtPost(two.guard));
    runTicks(two.state, 2);
    expect(two.guard.living).toMatchObject({ mutations: ['thickSkin', 'quickLegs'], earned: 0 });
  });
});

describe('the packs that come for a garden (AC-WAR-013.9)', () => {
  const DELAY = secondsToTicks(packs.delay);

  it('come some time after it was taken, for the camp centre there', () => {
    const all = setUp();
    // Nearer to the nests than the one that they come for.
    placeBuilding(all.state, 'campCentre', 'blue', 28, 12, { finished: true });
    const centre = centreAt(all.state, 'first');
    lose(all, 'first');
    runTicks(all.state, DELAY - 1);
    expect(nippers(all.state)).toHaveLength(0);
    tick(all.state);
    expect(nippers(all.state)).toHaveLength(5);
    expect(all.state.packs.map(({ targetId }) => targetId)).toEqual([centre.id]);
    runTicks(all.state, 10);
    expect(nippers(all.state)).toHaveLength(5);
    const { health } = centre;
    runUntil(all.state, () => centre.health < health);
  });

  it("don't come for a garden whose clinic is lost but that isn't taken", () => {
    const all = setUp();
    lose(all, 'first');
    runTicks(all.state, DELAY + 5);
    expect(nippers(all.state)).toHaveLength(0);
  });

  it('are more with each garden, in the order in which they are taken', () => {
    const all = setUp();
    const { state } = all;
    const taken = (['third', 'first', 'second'] as const).map((name) => {
      centreAt(state, name);
      lose(all, name);
      runTicks(state, 10);
      return name;
    });
    const arrived: number[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < DELAY + 40; i++) {
      tick(state);
      const fresh = nippers(state).filter(({ id }) => !seen.has(id));
      for (const { id } of fresh) seen.add(id);
      if (fresh.length > 0) arrived.push(fresh.length);
    }
    expect(taken).toHaveLength(3);
    expect(arrived).toEqual(packs.sizes.map((sizes) => sizes.reduce((sum, size) => sum + size)));
  });

  it('are counted by the order of the way for gardens that are taken in one tick', () => {
    const all = setUp();
    const { state } = all;
    centreAt(state, 'first');
    centreAt(state, 'second');
    lose(all, 'second', 'first');
    runTicks(state, DELAY);
    expect(nippers(state)).toHaveLength(11);
    expect(state.packs.map(({ unitIds }) => unitIds.length)).toEqual([5, 6]);
  });

  it('come from the nests of the garden in turn', () => {
    const all = setUp();
    const { state } = all;
    for (const name of NAMES) centreAt(state, name);
    lose(all, ...NAMES);
    runTicks(state, DELAY);
    const third = nippers(state).slice(-10);
    expect(third.slice(0, 5).every(({ y }) => y < 10)).toBe(true);
    expect(third.slice(5).every(({ y }) => y > 20)).toBe(true);
  });

  it("go for what else the player has when the camp centre there is lost, and not for Shinsei's units", () => {
    const all = setUp();
    const { state } = all;
    const centre = centreAt(state, 'first');
    placeBuilding(state, 'fuelPlant', 'blue', 40, 4, { finished: true });
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 8, 20, { finished: true });
    // Nearer to the nest.
    createUnit(state, 'mainTank', 'green', 38.5, 3.5);
    lose(all, 'first');
    centre.health = 0;
    runTicks(state, DELAY);
    expect(state.packs[0]?.targetId).toBe(plant.id);
  });

  it("go for the player's units once no building is left, and past Shinsei's that are nearer", () => {
    const all = setUp();
    const { state } = all;
    const centre = centreAt(state, 'first');
    createUnit(state, 'mainTank', 'green', 40.5, 3.5);
    const own = createUnit(state, 'repairBot', 'blue', 5.5, 24.5);
    lose(all, 'first');
    centre.health = 0;
    runTicks(state, DELAY + 1);
    expect(state.packs[0]?.targetId).toBe(own.id);
  });

  it("fight Shinsei's units that they meet on their way", () => {
    const all = setUp();
    const { state } = all;
    centreAt(state, 'first', 8);
    lose(all, 'first');
    runTicks(state, DELAY);
    const tank = createUnit(state, 'mainTank', 'green', 22.5, 7.5);
    const { health } = tank;
    runUntil(state, () => tank.health < health);
  });

  it("don't come any more once the city has given up", () => {
    const all = setUp();
    centreAt(all.state, 'first');
    lose(all, 'first');
    all.state.gaveUp.push('green');
    runTicks(all.state, DELAY + 5);
    expect(nippers(all.state)).toHaveLength(0);
  });
});
