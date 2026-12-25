import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../faction';
import { TileKind, tileAt } from '../map/map-data';
import { createMission } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { VALUES } from '../values';
import { COMBAT } from './combat';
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
    for (const faction of FACTIONS) {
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
    const longest = Math.max(...Object.values(VALUES.weapons).map((weapon) => weapon.range));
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
