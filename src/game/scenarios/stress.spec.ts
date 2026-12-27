import { describe, expect, it } from 'vitest';
import { TileKind, tileAt } from '../map/map-data';
import { distanceToBuilding } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { flareFactor } from '../economy/flares';
import { createMission, type MissionState } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { deepestOverlap } from '../testing/units';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { isTileInSight } from '../vision';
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
    for (const faction of ['blue', 'red'] as const) {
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

  it('has scout vehicles in the fight, and never more shots in a tick than fighters', () => {
    const state = create();
    let most = 0;
    const scouts = { shots: 0, most: 0 };
    runScenario(state, STRESS, 3000, () => {
      const fired = state.events.filter((event) => event.type === 'fired');
      const byScouts = fired.filter(({ weapon }) => weapon === 'scoutVehicle').length;
      most = Math.max(most, fired.length);
      scouts.shots += byScouts;
      scouts.most = Math.max(scouts.most, byScouts);
    });
    expect(most).toBeLessThanOrEqual(20);
    // One for each side, which fires every fourth tick. One that replaces another starts loaded.
    expect(scouts.most).toBeLessThanOrEqual(2);
    expect(scouts.shots).toBeGreaterThan(1000);
    expect(scouts.shots).toBeLessThan(1.1 * 2 * (3000 / 4));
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
    for (const faction of ['blue', 'red'] as const) {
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

describe('the buildings, harvesters, fog and flare of the stress scenario (AC-APP-004.1)', () => {
  it('gives each side a finished camp with fuel plants, a refinery, a barracks and a gun turret', () => {
    const state = create();
    for (const faction of ['blue', 'red'] as const) {
      expect(buildingsOf(state, faction, 'campCentre')).toHaveLength(1);
      expect(buildingsOf(state, faction, 'fuelPlant').length).toBeGreaterThanOrEqual(2);
      expect(buildingsOf(state, faction, 'substrateRefinery')).toHaveLength(1);
      expect(buildingsOf(state, faction, 'barracks')).toHaveLength(1);
      expect(buildingsOf(state, faction, 'gunTurret')).toHaveLength(1);
      expect(buildingsOf(state, faction).every(({ finished }) => finished)).toBe(true);
    }
  });

  it('keeps the units out of the buildings, and the buildings off the fighters', () => {
    const state = create();
    for (const unit of state.units) {
      for (const building of state.buildings) {
        expect(
          distanceToBuilding(building, unit),
          `${unit.type} in ${building.type}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('has the sides see only what they can, so that there is fog', () => {
    const state = create();
    expect(STRESS.uncovered).toBeFalsy();
    let hidden = 0;
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        if (!isTileInSight(state, 'blue', x, y)) hidden++;
      }
    }
    expect(hidden).toBeGreaterThan(state.map.width * state.map.height * 0.4);
  });

  it('has the harvesters bring substrate to their refinery', () => {
    const state = create();
    const start = state.resources.blue.substrate;
    runScenario(state, STRESS, secondsToTicks(120));
    for (const faction of ['blue', 'red'] as const) {
      expect(state.resources[faction].substrate, faction).toBeGreaterThan(start);
    }
  });

  it('has a flare within the first minute, which cuts fuel and then ends', () => {
    const state = create();
    const seen: number[] = [];
    runScenario(state, STRESS, secondsToTicks(90), () => seen.push(flareFactor(state)));
    expect(Math.min(...seen)).toBe(VALUES.flares.fuelFraction);
    expect(seen.at(-1)).toBe(1);
  });

  it('is the same mission every time, apart from the seed it is given', () => {
    const run = () => {
      const state = create();
      runScenario(state, STRESS, 600);
      return state.units.map(({ x, y }) => [x, y]);
    };
    expect(run()).toEqual(run());
  });

  it('keeps its 80 units, with the harvesters at work', () => {
    const state = create();
    for (let i = 0; i < 6000; i++) {
      runScenario(state, STRESS, 1);
      expect(state.units).toHaveLength(80);
    }
    // After a result nothing would advance, and there would be nothing to measure.
    expect(state.result).toBeUndefined();
  });
});
