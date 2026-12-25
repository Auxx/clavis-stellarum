import { describe, expect, it } from 'vitest';
import { towersWork } from '../buildings/broadcast-tower';
import { secondsToTicks } from '../clock';
import { FACTIONS } from '../faction';
import { TileKind, tileAt } from '../map/map-data';
import { createMission, tick } from '../mission';
import { VALUES } from '../values';
import { BUILDINGS, CAMP_BUILDINGS } from './buildings';
import { DEV_SCENARIOS } from './dev-scenarios';
import { TEST_MISSION } from './test-mission';

describe('the buildings scenario', () => {
  const state = createMission({ scenario: BUILDINGS, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[BUILDINGS.name]).toBe(BUILDINGS);
    expect(BUILDINGS.name).toBe('buildings');
  });

  it('has every building type of a camp for both factions, finished and rising, once each', () => {
    const kinds = state.buildings.map(
      (building) => `${building.faction} ${building.type} ${building.finished ? 'done' : 'rising'}`,
    );
    const expected = FACTIONS.flatMap((faction) =>
      CAMP_BUILDINGS.flatMap((type) => [`${faction} ${type} done`, `${faction} ${type} rising`]),
    );
    const ofCamps = kinds.filter((kind) => !kind.includes('broadcastTower'));
    expect(ofCamps.sort()).toEqual(expected.sort());
  });

  it('has a finished broadcast tower for both factions, both with fuel, and none that is rising', () => {
    const towers = state.buildings.filter(({ type }) => type === 'broadcastTower');
    expect(towers.map(({ faction, finished }) => ({ faction, finished }))).toEqual(
      FACTIONS.map((faction) => ({ faction, finished: true })),
    );
    for (const faction of FACTIONS) expect(towersWork(state, faction), faction).toBe(true);
  });

  it('gives each rising building a share built between none and all, and no two the same', () => {
    const rising = state.buildings.filter((building) => !building.finished);
    for (const building of rising) {
      const total = secondsToTicks(VALUES.buildings[building.type].buildTime);
      expect(building.builtTicks, building.type).toBeGreaterThan(0);
      expect(building.builtTicks, building.type).toBeLessThan(total);
    }
    const shares = rising
      .filter((building) => building.faction === 'blue')
      .map(
        (building) =>
          building.builtTicks / secondsToTicks(VALUES.buildings[building.type].buildTime),
      );
    expect(new Set(shares.map((share) => share.toFixed(2))).size).toBe(CAMP_BUILDINGS.length);
  });

  it('gives only the finished barracks of blue a queue, to show the spinner', () => {
    const busy = state.buildings.filter(({ production }) => production?.queue.length);
    expect(busy.map(({ type, faction, finished }) => ({ type, faction, finished }))).toEqual([
      { type: 'barracks', faction: 'blue', finished: true },
    ]);
  });

  it('stands them on free ground, a tile apart', () => {
    for (const building of state.buildings) {
      const { width, height } = VALUES.buildings[building.type].size;
      for (let y = building.y - 1; y <= building.y + height; y++) {
        for (let x = building.x - 1; x <= building.x + width; x++) {
          const inside =
            x >= building.x && x < building.x + width && y >= building.y && y < building.y + height;
          if (inside) expect(tileAt(state.map, x, y)).toBe(TileKind.Ground);
          else {
            const other = state.buildings.find(
              (o) =>
                o !== building &&
                x >= o.x &&
                x < o.x + VALUES.buildings[o.type].size.width &&
                y >= o.y &&
                y < o.y + VALUES.buildings[o.type].size.height,
            );
            expect(other, `${building.type} at ${building.x}, ${building.y}`).toBeUndefined();
          }
        }
      }
    }
  });

  it('starts blue in the middle of its two groups, so that a phone shows them both', () => {
    // The towers stand apart, at the right edge.
    const blue = state.buildings.filter(
      ({ faction, type }) => faction === 'blue' && type !== 'broadcastTower',
    );
    const xs = blue.map((building) => building.x + VALUES.buildings[building.type].size.width / 2);
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
    expect(Math.abs(state.map.blueStart.x + 0.5 - middle)).toBeLessThan(1);
  });

  it('keeps a harvester unloading at the finished refinery of blue, to show its spinner', () => {
    const mission = createMission({ scenario: BUILDINGS, seed: 1 });
    const script = () => BUILDINGS.script?.(mission) ?? [];
    let commands = script();
    const [harvester] = mission.units;
    const refinery = mission.buildings.find(
      ({ type, faction, finished }) =>
        type === 'substrateRefinery' && faction === 'blue' && finished,
    );
    if (!harvester || !refinery) throw new Error('not there');
    const { x, y } = harvester;
    const stored = mission.resources.blue.substrate;
    for (let i = 0; i < secondsToTicks(4 * VALUES.economy.unloadTime); i++) {
      tick(mission, commands);
      commands = script();
      expect(harvester.harvest).toMatchObject({ phase: 'unloading', refineryId: refinery.id });
      expect(mission.events).toEqual([]);
    }
    expect({ x: harvester.x, y: harvester.y }).toEqual({ x, y });
    // It delivers nothing, so that the scenario's amounts stay as they are.
    expect(mission.resources.blue.substrate).toBe(stored);
  });

  it('has no other units, and leaves blue without buildings in the test mission', () => {
    expect(state.units.map(({ type, faction }) => ({ type, faction }))).toEqual([
      { type: 'harvester', faction: 'blue' },
    ]);
    const test = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(test.buildings.filter(({ faction }) => faction === 'blue')).toEqual([]);
  });

  it('shows all of it to the player (D-27.8)', () => {
    const shown = createMission({ scenario: BUILDINGS, seed: 1 });
    expect(shown.vision.blue.watchers.every((count) => count > 0)).toBe(true);
  });
});
