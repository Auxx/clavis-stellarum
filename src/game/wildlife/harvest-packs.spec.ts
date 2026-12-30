import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { tileIndex, type TilePosition } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { createUnit, isCalm, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { drawPacks, gatherRound, noteUnloaded } from './harvest-packs';

const { substratePerPack, packSizes, maxNippers } = VALUES.foundation;

/** Two fields, 40 tiles apart, each with a nest above it. */
const ROWS = Array.from({ length: 24 }, (_, y) =>
  Array.from({ length: 60 }, (_, x) => {
    if (x === 0 && y === 0) return 'B';
    if (y === 2 && (x === 8 || x === 48)) return 'n';
    if (y >= 14 && y < 17 && ((x >= 8 && x < 11) || (x >= 48 && x < 51))) return 's';
    return '.';
  }).join(''),
);
const LEFT = { x: 9, y: 15 };
const RIGHT = { x: 49, y: 15 };

const start = (harvestingDrawsPacks = true): MissionState =>
  createMission({
    scenario: {
      name: 'fields',
      map: { name: 'fields', rows: ROWS },
      units: [],
      uncovered: true,
      flares: 'announced',
      harvestingDrawsPacks,
    },
    seed: 1,
  });

const nippers = ({ units }: MissionState) => units.filter(({ type }) => type === 'nipper');
const unloadFrom = (state: MissionState, { x, y }: TilePosition, amount = substratePerPack) =>
  noteUnloaded(state, 'blue', amount, tileIndex(state.map, x, y));
/** A harvester that nothing destroys and that stays where it is. */
function harvesterAt(state: MissionState, { x, y }: TilePosition): Unit {
  const unit = createUnit(state, 'harvester', 'blue', x + 0.5, y + 0.5);
  unit.health = 1e6;
  return unit;
}

describe('packs for substrate (AC-WLD-005.1)', () => {
  it('come each time the amount has been unloaded, and not before', () => {
    const state = start();
    harvesterAt(state, LEFT);
    unloadFrom(state, LEFT, substratePerPack - 1);
    drawPacks(state);
    expect(state.packs).toEqual([]);
    unloadFrom(state, LEFT, 1);
    drawPacks(state);
    expect(nippers(state)).toHaveLength(4);
    drawPacks(state);
    expect(state.packs).toHaveLength(1);
    unloadFrom(state, LEFT, substratePerPack);
    drawPacks(state);
    expect(state.packs).toHaveLength(2);
  });

  it('have 4, then 5, then 6 nippers, and 6 from then on', () => {
    const state = start();
    const sizes = [1, 2, 3, 4, 5].map(() => {
      state.units = [];
      state.packs = [];
      unloadFrom(state, LEFT);
      drawPacks(state);
      return nippers(state).length;
    });
    expect(packSizes).toEqual([4, 5, 6]);
    expect(sizes).toEqual([4, 5, 6, 6, 6]);
  });

  it.each([
    ['left', LEFT, RIGHT, 8.5],
    ['right', RIGHT, LEFT, 48.5],
  ])('come from the nest nearest to the %s field, for the harvester there', (_, at, other, x) => {
    const state = start();
    harvesterAt(state, other);
    const there = harvesterAt(state, at);
    createUnit(state, 'rifleInfantry', 'blue', x, 6.5);
    unloadFrom(state, at);
    drawPacks(state);
    for (const nipper of nippers(state)) {
      expect(Math.hypot(nipper.x - x, nipper.y - 2.5)).toBeLessThan(2);
    }
    expect(state.packs[0]?.targetId).toBe(there.id);
  });

  it('go on to the next harvester, past nearer units, when theirs is gone', () => {
    const state = start();
    const first = harvesterAt(state, LEFT);
    const next = harvesterAt(state, RIGHT);
    const camp = createUnit(state, 'mobileCamp', 'blue', 14.5, 20.5);
    unloadFrom(state, LEFT);
    drawPacks(state);
    first.health = 0;
    tick(state);
    expect(state.packs[0]?.targetId).toBe(next.id);
    next.health = 0;
    tick(state);
    expect(state.packs[0]?.targetId).toBe(camp.id);
  });

  it("go for the player's harvester, past one of an opponent's that is nearer", () => {
    const state = start();
    const [theirs, near] = [LEFT, { x: 12, y: 15 }].map(({ x, y }) => {
      const unit = createUnit(state, 'harvester', 'green', x + 0.5, y + 0.5);
      unit.health = 1e6;
      return unit;
    });
    const first = harvesterAt(state, { x: 14, y: 18 });
    const next = harvesterAt(state, RIGHT);
    unloadFrom(state, LEFT);
    drawPacks(state);
    expect(state.packs[0]?.targetId).toBe(first.id);
    first.health = 0;
    tick(state);
    expect(state.packs[0]?.targetId).toBe(next.id);
    // Without any of the player's units there is nobody to go for.
    next.health = 0;
    tick(state);
    expect(state.packs[0]?.targetId).toBeNull();
    expect([theirs?.health, near?.health]).toEqual([1e6, 1e6]);
  });

  it('count what real harvesters unload, bit by bit, of the player only', () => {
    const state = start();
    placeBuilding(state, 'fuelPlant', 'blue', 2, 14, { finished: true });
    placeBuilding(state, 'substrateRefinery', 'blue', 5, 18, { finished: true });
    harvesterAt(state, { x: 8, y: 18 });
    const { substrate } = state.resources.blue;
    let when = 0;
    for (let i = 0; i < secondsToTicks(200) && state.packs.length === 0; i++) {
      tick(state);
      when = state.resources.blue.substrate - substrate;
    }
    expect(state.packs).toHaveLength(1);
    expect(when).toBeGreaterThanOrEqual(substratePerPack);
    expect(when).toBeLessThan(substratePerPack + 10);
    expect(nippers(state).every(({ x }) => x < 12)).toBe(true);

    const other = start();
    noteUnloaded(other, 'red', substratePerPack, tileIndex(other.map, LEFT.x, LEFT.y));
    drawPacks(other);
    expect(other.packs).toEqual([]);
  });

  it('do not come in a mission that does not say so (AC-TUT-005.3)', () => {
    const state = start(false);
    unloadFrom(state, LEFT);
    drawPacks(state);
    expect(state.harvestPacks).toBeNull();
    expect(state.units).toEqual([]);
  });
});

describe('at most 12 nippers at once (AC-WLD-005.2)', () => {
  it('has a pack that would be too much come later, and loses none', () => {
    const state = start();
    harvesterAt(state, LEFT);
    for (let i = 0; i < 4; i++) unloadFrom(state, LEFT);
    drawPacks(state);
    // 4 and 5, but not 6 more.
    expect(nippers(state)).toHaveLength(9);
    const came = new Set(nippers(state).map(({ id }) => id));
    for (let i = 0; i < 20; i++) {
      const [one] = nippers(state);
      if (one) one.health = 0;
      tick(state);
      expect(nippers(state).length).toBeLessThanOrEqual(maxNippers);
      for (const { id } of nippers(state)) came.add(id);
    }
    expect(came.size).toBe(4 + 5 + 6 + 6);
  });
});

describe('animals round the field (AC-WLD-005.3)', () => {
  it('gather there, attack nobody and are not attacked', () => {
    const state = start();
    const harvester = harvesterAt(state, LEFT);
    unloadFrom(state, LEFT);
    tick(state);
    // Those that were after the harvester stop too.
    const full = harvester.health;
    const squad = createUnit(state, 'rifleInfantry', 'blue', 14.5, 15.5);
    gatherRound(state, { x: 8, y: 14, width: 3, height: 3 });
    runTicks(state, secondsToTicks(20));
    const all = nippers(state);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.length).toBeLessThanOrEqual(maxNippers);
    expect(all.every(isCalm)).toBe(true);
    for (const { x, y, health } of all) {
      expect(health).toBe(VALUES.units.nipper.health);
      expect(Math.hypot(x - 9.5, y - 15.5)).toBeLessThan(5);
    }
    expect(harvester.health).toBe(full);
    expect(squad.health).toBe(VALUES.units.rifleInfantry.health);
    // On every side of it.
    expect(all.some(({ x }) => x < 8) && all.some(({ x }) => x > 11)).toBe(true);
    expect(all.some(({ y }) => y < 14) && all.some(({ y }) => y > 17)).toBe(true);
  });

  it('are no more than there were once a city has given up (AC-WAR-011.8)', () => {
    const state = start();
    state.gaveUp.push('green');
    gatherRound(state, { x: 8, y: 14, width: 3, height: 3 });
    expect(nippers(state)).toEqual([]);
  });

  it('come no more for what is unloaded afterwards', () => {
    const state = start();
    gatherRound(state, { x: 8, y: 14, width: 3, height: 3 });
    const count = nippers(state).length;
    unloadFrom(state, LEFT);
    drawPacks(state);
    expect(nippers(state)).toHaveLength(count);
  });
});
