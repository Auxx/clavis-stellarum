import { expect, test } from 'vitest';
import * as buildings from './buildings/building';
import * as mapData from './map/map-data';
import * as mission from './mission';
import * as firstInstalment from './scenarios/first-instalment';
import * as stress from './scenarios/stress';
import * as unit from './units/unit';
import * as values from './values';
import * as packs from './wildlife/packs';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createMission, tick } = mission;
const { placeBuilding } = buildings;
const { STRESS } = stress;
const { FIRST_INSTALMENT } = firstInstalment;
const { createUnit } = unit;
const { VALUES } = values;
const { sendPack } = packs;

/**
 * The most milliseconds a tick of the stress scenario may take in Node on the reference
 * desktop (NF-4.3). Change both together.
 */
const TICK_BUDGET_MS = 5;

test('a mission under full load', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  let commands = STRESS.script?.(state) ?? [];

  // Long enough for units to fall and be replaced. The scenario's script is measured
  // too, but does next to nothing.
  const { latency } = await bench('a tick of the stress scenario', () => {
    tick(state, commands);
    commands = STRESS.script?.(state) ?? [];
  }).run({ iterations: 4000 });
  expect(state.units).toHaveLength(80);
  // Not the slowest tick of all, which may only have been interrupted.
  expect(latency.p99).toBeLessThan(TICK_BUDGET_MS);
});

test('a mission under full load with packs of nippers', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  let commands = STRESS.script?.(state) ?? [];
  const nest = { x: state.map.blueStart.x + 20, y: state.map.blueStart.y - 20 };
  state.map.nests.push(nest);
  let most = 0;
  let sum = 0;
  let ticks = 0;

  const { latency } = await bench('a tick of the stress scenario with 24 nippers', () => {
    // Nobody but nippers falls, or there would be fewer units with time.
    for (const unit of state.units) {
      if (unit.faction !== 'wildlife') unit.health = 1e6;
    }
    // A new pack as soon as there is room for one, so that there are about 24 all the time.
    let nippers = state.packs.reduce((count, { unitIds }) => count + unitIds.length, 0);
    for (; nippers + 6 <= 24; nippers += 6) sendPack(state, nest, 6);
    most = Math.max(most, nippers);
    sum += nippers;
    ticks++;
    tick(state, commands);
    commands = STRESS.script?.(state) ?? [];
  }).run({ iterations: 4000 });
  expect(most).toBe(24);
  expect(state.units.filter(({ faction }) => faction !== 'wildlife')).toHaveLength(80);
  expect(sum / ticks).toBeGreaterThan(18);
  expect(latency.p99).toBeLessThan(TICK_BUDGET_MS);
});

test('a mission under full load with shield carriers', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  let commands = STRESS.script?.(state) ?? [];
  // Two behind the fighters of each side, so that nearly every shot is one that a shield stops.
  const { blueStart } = state.map;
  const carriers = (
    [
      ['blue', 1],
      ['red', 10],
    ] as const
  ).flatMap(([side, dx]) =>
    [-1, 1].map((dy) =>
      createUnit(state, 'shieldCarrier', side, blueStart.x + dx + 0.5, blueStart.y + dy + 0.5),
    ),
  );
  let stopped = 0;

  const { latency } = await bench('a tick of the stress scenario with 4 shield carriers', () => {
    // They never run out, or there would be less to do.
    for (const { shield } of carriers) if (shield) shield.strength = VALUES.shields.strength;
    tick(state, commands);
    stopped += state.events.filter(({ type }) => type === 'shieldHit').length;
    commands = STRESS.script?.(state) ?? [];
  }).run({ iterations: 4000 });
  expect(state.units).toEqual(expect.arrayContaining(carriers));
  expect(stopped).toBeGreaterThan(4000);
  expect(latency.p99).toBeLessThan(TICK_BUDGET_MS);
});

// The units on parade behind the ridge are bystanders, so only what fights costs time.
test('a mission with a camp that is only there to be seen', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  let commands = STRESS.script?.(state) ?? [];
  const { bystanders } = createMission({ scenario: FIRST_INSTALMENT, seed: 1 });
  state.bystanders.push(...bystanders);
  expect(bystanders.length).toBeGreaterThanOrEqual(40);

  const { latency } = await bench('a tick of the stress scenario with 52 bystanders', () => {
    tick(state, commands);
    commands = STRESS.script?.(state) ?? [];
  }).run({ iterations: 4000 });
  expect(latency.p99).toBeLessThan(TICK_BUDGET_MS);
});

// A group turns round too seldom to show in the ticks above, so that is measured alone.
test('a turning group', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  const unitIds = state.units.slice(0, 20).map(({ id }) => id);
  let south = false;

  // Each order also throws the old paths away, so every tick searches as many new ones
  // as a tick may.
  const { latency } = await bench('a tick in which 20 units are ordered to turn round', () => {
    south = !south;
    tick(state, [{ type: 'move', faction: 'blue', unitIds, x: 5.5, y: south ? 52.5 : 12.5 }]);
  }).run({ iterations: 500 });
  expect(latency.p75).toBeLessThan(TICK_BUDGET_MS);
});

test('a group that attacks a building', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  const group = state.units.slice(0, 20);
  const unitIds = group.map(({ id }) => id);
  const places = group.map(({ x, y }) => ({ x, y }));
  // On the other side of the map, so that the searches are long.
  const redStart = mapData.redStartOf(state.map);
  const target = placeBuilding(state, 'vehicleFactory', 'red', redStart.x, redStart.y + 4, {
    finished: true,
  });

  // Each order throws the old paths away, as above. The units are put back every time,
  // so that they never get there.
  const { latency } = await bench('a tick in which 20 units are ordered to attack', () => {
    tick(state, [{ type: 'attack', faction: 'blue', unitIds, targetId: target.id }]);
    group.forEach((unit, i) => Object.assign(unit, places[i]));
  }).run({ iterations: 500 });
  expect(state.buildings).toContain(target);
  expect(latency.p75).toBeLessThan(TICK_BUDGET_MS);
});

test('a group whose target turns out to be gone', async ({ bench }) => {
  const state = createMission({ scenario: STRESS, seed: 1 });
  const group = state.units.filter(({ faction }) => faction === 'blue');
  expect(group).toHaveLength(40);
  const places = group.map(({ x, y }) => ({ x, y }));
  // On the other side of the map, where a unit sees that nothing stands there.
  const redStart = mapData.redStartOf(state.map);
  const place = { type: 'vehicleFactory', x: redStart.x, y: redStart.y + 4 } as const;
  const scout = createUnit(state, 'harvester', 'blue', place.x - 0.5, place.y - 0.5);
  const targetId = state.nextId++;
  const { x, y, health } = scout;

  // The units are put back with the order every time, so that all of them lose the target in
  // every tick. They don't travel, because units on their way have their paths by then and
  // search for new ones in the ticks after this one. Nobody falls, or there would be fewer.
  const { latency } = await bench('a tick in which 40 units lose their target', () => {
    group.forEach((unit, i) => {
      unit.order = { type: 'attack', targetId, remembered: { ...place }, chase: null };
      Object.assign(unit, places[i], { travel: null, health: VALUES.units[unit.type].health });
    });
    // Red fires at it, and others push it aside.
    Object.assign(scout, { x, y, health });
    tick(state);
  }).run({ iterations: 500 });
  expect(state.units).toEqual(expect.arrayContaining([scout, ...group]));
  for (const unit of group) expect(unit.order).toMatchObject({ type: 'move' });
  expect(latency.p75).toBeLessThan(TICK_BUDGET_MS);
});
