import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../faction';
import { TileKind, tileAt } from '../map/map-data';
import { createMission, type MissionState } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { STRESS } from './stress';

const create = () => createMission({ scenario: STRESS, seed: 1 });

const isMoving = (unit: Unit) => Math.hypot(unit.x - unit.prevX, unit.y - unit.prevY) > 0.01;
const isFighting = (unit: Unit) => unit.targetId !== null;
const count = (state: MissionState, test: (unit: Unit) => boolean) =>
  state.units.filter(test).length;

describe('the stress scenario (AC-APP-004.1, AC-APP-004.4)', () => {
  it('is a development scenario, found by its name', () => {
    expect(STRESS.name).toBe('stress');
    expect(DEV_SCENARIOS[STRESS.name]).toBe(STRESS);
  });

  it('starts with 80 units, half of each side, on free ground and clear of each other', () => {
    const state = create();
    expect(state.units).toHaveLength(80);
    for (const faction of FACTIONS) {
      expect(count(state, (unit) => unit.faction === faction)).toBe(40);
    }
    for (const unit of state.units) {
      const kind = tileAt(state.map, Math.floor(unit.x), Math.floor(unit.y));
      expect(kind).not.toBe(TileKind.Rock);
    }
    expect(deepestOverlap(state.units)).toBeLessThan(1e-6);
  });

  it('keeps about 40 units moving and 20 fighting, for minutes', () => {
    const state = create();
    runScenario(state, STRESS, 60);
    let ticks = 0;
    let moving = 0;
    let fighting = 0;
    let destroyed = 0;
    const window = { moving: 0, fighting: 0 };
    runScenario(state, STRESS, 6000, () => {
      ticks++;
      moving += count(state, isMoving);
      fighting += count(state, isFighting);
      destroyed += state.events.filter(({ type }) => type === 'destroyed').length;
      window.moving += count(state, isMoving);
      window.fighting += count(state, isFighting);
      // Turning round and replacing units lower the load for a moment, but never for long.
      if (ticks % 100 === 0) {
        expect(window.moving / 100).toBeGreaterThan(25);
        expect(window.fighting / 100).toBeGreaterThan(17);
        window.moving = window.fighting = 0;
      }
    });
    expect(moving / ticks).toBeGreaterThan(37);
    expect(moving / ticks).toBeLessThan(43);
    expect(fighting / ticks).toBeGreaterThan(19);
    expect(fighting / ticks).toBeLessThanOrEqual(20);
    // Units do fall, so the fight goes on only because they are replaced.
    expect(destroyed).toBeGreaterThan(20);
  });

  it('puts a new unit in the place of each one that falls', () => {
    const state = create();
    const start = state.units.map(({ type, faction }) => `${faction} ${type}`).sort();
    for (let i = 0; i < 3000; i++) {
      runScenario(state, STRESS, 1);
      expect(state.units).toHaveLength(80);
    }
    expect(state.units.map(({ type, faction }) => `${faction} ${type}`).sort()).toEqual(start);
    expect(deepestOverlap(state.units)).toBeLessThan(0.5);
  });

  it('replaces the side and type that fell, also when others have left their place', () => {
    const state = create();
    const away = state.units.filter((unit) => unit.faction === 'blue' && unit.id > 40).slice(0, 10);
    for (const unit of away) unit.y += 5;
    const fallen = state.units.find((unit) => unit.faction === 'red' && unit.id > 50);
    if (!fallen) throw new Error('no red fighter');
    state.units.splice(state.units.indexOf(fallen), 1);
    STRESS.script?.(state);
    expect(state.units).toHaveLength(80);
    expect(state.units.at(-1)).toMatchObject({ type: fallen.type, faction: 'red' });
  });

  it('sends both moving groups all the way there and back', () => {
    const state = create();
    // Those that move are the only ones that leave their place by more than a push.
    const reached = new Map<number, { north: number; south: number }>();
    const firstIds = new Set(state.units.map(({ id }) => id));
    runScenario(state, STRESS, 3000, () => {
      for (const { id, y } of state.units) {
        const seen = reached.get(id) ?? { north: y, south: y };
        reached.set(id, { north: Math.min(seen.north, y), south: Math.max(seen.south, y) });
      }
    });
    for (const faction of FACTIONS) {
      const farthest = state.units
        .filter((unit) => unit.faction === faction && firstIds.has(unit.id))
        .map(({ id }) => {
          const seen = reached.get(id);
          return seen ? seen.south - seen.north : 0;
        });
      expect(Math.max(...farthest)).toBeGreaterThan(30);
      expect(farthest.filter((distance) => distance > 10).length).toBeGreaterThanOrEqual(20);
    }
  });

  it('keeps the moving and the idle units out of the fight', () => {
    const state = create();
    runScenario(state, STRESS, 3000);
    const unhurt = (unit: Unit) => unit.health === VALUES.units[unit.type].health;
    expect(count(state, (unit) => !isFighting(unit) && unhurt(unit))).toBeGreaterThanOrEqual(60);
  });
});
