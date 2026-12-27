import { describe, expect, it } from 'vitest';
import { weaponOf } from '../combat/weapons';
import { TileKind, tileAt } from '../map/map-data';
import { createMission, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { VALUES } from '../values';
import { COMBAT, COMBAT_SHINSEI } from './combat';
import { DEV_SCENARIOS } from './dev-scenarios';

describe('the combat scenario', () => {
  const create = () => createMission({ scenario: COMBAT, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(COMBAT.name).toBe('combat');
    expect(DEV_SCENARIOS[COMBAT.name]).toBe(COMBAT);
  });

  it('gives each side the same few units of every kind that fights, and blue an arc bot', () => {
    const { units } = create();
    const typesOf = (faction: string) =>
      units
        .filter((unit) => unit.faction === faction && unit.type !== 'arcBot')
        .map((unit) => unit.type)
        .sort();
    for (const faction of ['blue', 'red'] as const) {
      expect(typesOf(faction)).toEqual(typesOf('blue'));
      expect(new Set(typesOf(faction))).toEqual(
        new Set(['rifleInfantry', 'rocketInfantry', 'mainTank']),
      );
    }
  });

  it('has one arc bot, which is blue (REQ-UNT-009)', () => {
    const bots = create().units.filter(({ type }) => type === 'arcBot');
    expect(bots.map(({ faction }) => faction)).toEqual(['blue']);
  });

  it('has the two sides face each other', () => {
    for (const unit of create().units) {
      const towards = unit.faction === 'blue' ? 1 : -1;
      expect(Math.cos(unit.hullAngle)).toBeCloseTo(towards);
      expect(unit).toMatchObject({
        turretAngle: unit.hullAngle,
        prevHullAngle: unit.hullAngle,
        prevTurretAngle: unit.hullAngle,
      });
    }
  });

  it('stands them on free ground, out of range of each other until ordered', () => {
    const state = create();
    for (const unit of state.units) {
      expect(tileAt(state.map, Math.floor(unit.x), Math.floor(unit.y))).toBe(TileKind.Ground);
    }
    const weapons = state.units.flatMap(({ type }) => weaponOf({ type }) ?? []);
    const longest = Math.max(...weapons.map((weapon) => VALUES.weapons[weapon].range));
    for (const a of state.units.filter((unit) => unit.faction === 'blue')) {
      for (const b of state.units.filter((unit) => unit.faction === 'red')) {
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        expect(apart).toBeGreaterThan(longest);
        // Near enough to fit on one screen.
        expect(apart).toBeLessThan(12);
      }
    }
    runTicks(state, 100);
    expect(state.units.every((unit) => unit.health === VALUES.units[unit.type].health)).toBe(true);
  });
});

describe("the combat scenario with Shinsei's units (REQ-UNT-014 to 016)", () => {
  const create = () => createMission({ scenario: COMBAT_SHINSEI, seed: 1 });

  it('is a development scenario with each of them, on free ground', () => {
    expect(DEV_SCENARIOS[COMBAT_SHINSEI.name]).toBe(COMBAT_SHINSEI);
    const state = create();
    const types = state.units.filter(({ faction }) => faction === 'green').map(({ type }) => type);
    expect(new Set(types)).toEqual(new Set(['augmentedTrooper', 'tamedBeast', 'chimera']));
    for (const { x, y } of state.units) {
      expect(tileAt(state.map, Math.floor(x), Math.floor(y))).toBe(TileKind.Ground);
    }
  });

  it('has nobody fight until the player goes nearer', () => {
    const state = create();
    runTicks(state, 100);
    expect(state.units.every(({ type, health }) => health === VALUES.units[type].health)).toBe(
      true,
    );
    const unitIds = state.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
    const { x, y } = state.map.blueStart;
    tick(state, [{ type: 'move', faction: 'blue', unitIds, x: x + 4, y }]);
    runTicks(state, 200);
    expect(state.units.some(({ type, health }) => health < VALUES.units[type].health)).toBe(true);
  });
});
