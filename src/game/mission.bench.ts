import { expect, test } from 'vitest';
import * as buildings from './buildings/building';
import * as mission from './mission';
import * as stress from './scenarios/stress';

// Copy exports to locals: reading them through the module runner on every call
// would be measured too.
const { createMission, tick } = mission;
const { placeBuilding } = buildings;
const { STRESS } = stress;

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
  const { redStart } = state.map;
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
