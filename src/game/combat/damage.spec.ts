import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import { type Building, placeBuilding } from '../buildings/building';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { UNIT_TYPES, type UnitType, VALUES, WEAPON_TYPES } from '../values';
import { armourOf, damageBuilding, damagePerShot, damageToUnit, fireAt } from './damage';
import { ticksBetweenShots } from './weapons';

function unit(type: UnitType, faction: Faction): Unit {
  return createUnit({ units: [], nextId: 1 }, type, faction, 5, 5);
}

/** The health the target loses while the shooter fires at it on every tick for some seconds. */
function damageOver(seconds: number, shooter: Unit, target: Unit): number {
  target.health = 1_000_000;
  for (let tick = 1; tick <= seconds * TICK_RATE; tick++) fireAt(tick, shooter, target);
  return 1_000_000 - target.health;
}

describe('armourOf', () => {
  it('is light for infantry and heavy for vehicles (REQ-UNT-001)', () => {
    const armour = UNIT_TYPES.map((type) => [type, armourOf(type)]);
    expect(Object.fromEntries(armour)).toEqual({
      rifleInfantry: 'light',
      rocketInfantry: 'light',
      mainTank: 'heavy',
      harvester: 'heavy',
      mobileCamp: 'heavy',
    });
  });
});

describe('damagePerShot', () => {
  it('spreads the damage per second in the table over the shots (AC-UNT-005.1)', () => {
    for (const weapon of WEAPON_TYPES) {
      const { damagePerSecond, damageMultiplier } = VALUES.weapons[weapon];
      const shotsPerSecond = TICK_RATE / ticksBetweenShots(weapon);
      for (const target of ['light', 'heavy', 'building'] as const) {
        const perSecond = damagePerShot(weapon, target) * shotsPerSecond;
        expect(perSecond).toBeCloseTo(damagePerSecond * damageMultiplier[target], 8);
      }
    }
  });

  it('differs by target: a rifle shot does 6 to light armour and 1.5 to heavy', () => {
    expect(damagePerShot('rifleInfantry', 'light')).toBeCloseTo(6, 8);
    expect(damagePerShot('rifleInfantry', 'heavy')).toBeCloseTo(1.5, 8);
    expect(damagePerShot('rifleInfantry', 'building')).toBeCloseTo(1.5, 8);
  });

  it('is nothing from a gun turret to a building', () => {
    expect(damagePerShot('gunTurret', 'building')).toBe(0);
  });
});

describe('damageToUnit', () => {
  it('depends on the armour of the unit that is hit (AC-UNT-005.1)', () => {
    for (const type of UNIT_TYPES) {
      const damage = damageToUnit('rocketInfantry', 'blue', unit(type, 'red'));
      expect(damage).toBe(damagePerShot('rocketInfantry', armourOf(type)));
      expect(damage).toBeGreaterThan(0);
    }
  });

  it("is always 0 to a unit of the shooter's own faction (AC-UNT-004.5)", () => {
    for (const faction of ['blue', 'red'] as const) {
      for (const weapon of WEAPON_TYPES) {
        for (const type of UNIT_TYPES) {
          expect(damageToUnit(weapon, faction, unit(type, faction))).toBe(0);
        }
      }
    }
  });
});

describe('damageBuilding', () => {
  function barracks(faction: Faction): Building {
    const state = missionOn('B...', '....', '...R');
    return placeBuilding(state, 'barracks', faction, 1, 0, { finished: true });
  }

  it('does the damage of one shot with the multiplier for buildings (AC-UNT-005.1)', () => {
    const full = VALUES.buildings.barracks.health;
    // 6 a shot at 25%, 36 at 100%, 30 at 100%, and nothing from a gun turret.
    const damage = { rifleInfantry: 1.5, rocketInfantry: 36, mainTank: 30, gunTurret: 0 };
    for (const weapon of WEAPON_TYPES) {
      const target = barracks('red');
      damageBuilding(weapon, 'blue', target);
      expect(full - target.health, weapon).toBeCloseTo(damage[weapon], 8);
    }
  });

  it("does nothing to the shooter's own faction (AC-UNT-004.5)", () => {
    const target = barracks('blue');
    damageBuilding('mainTank', 'blue', target);
    expect(target.health).toBe(VALUES.buildings.barracks.health);
  });

  it('never takes health below 0', () => {
    const target = barracks('red');
    target.health = 1;
    damageBuilding('mainTank', 'blue', target);
    expect(target.health).toBe(0);
  });
});

describe('fireAt', () => {
  it('fires at once, then again only when the time between shots has passed', () => {
    const shooter = unit('rifleInfantry', 'blue');
    const target = unit('mobileCamp', 'red');
    const shots: number[] = [];
    for (let tick = 7; tick < 40; tick++) {
      if (fireAt(tick, shooter, target)) shots.push(tick);
    }
    // 0.5 seconds is 10 ticks.
    expect(shots).toEqual([7, 17, 27, 37]);
    const perShot = damagePerShot('rifleInfantry', 'heavy');
    expect(target.health).toBeCloseTo(VALUES.units.mobileCamp.health - 4 * perShot, 8);
  });

  it('does not save up shots while it has nothing to fire at', () => {
    const shooter = unit('mainTank', 'blue');
    const target = unit('mobileCamp', 'red');
    expect(fireAt(1, shooter, target)).toBe(true);
    expect(fireAt(500, shooter, target)).toBe(true);
    expect(fireAt(501, shooter, target)).toBe(false);
  });

  it('does not make a new target wait less: the time between shots belongs to the shooter', () => {
    const shooter = unit('mainTank', 'blue');
    const second = unit('mainTank', 'red');
    expect(fireAt(1, shooter, unit('mainTank', 'red'))).toBe(true);
    expect(fireAt(2, shooter, second)).toBe(false);
    expect(second.health).toBe(VALUES.units.mainTank.health);
  });

  it('does the damage per second in the table on average (AC-UNT-005.1)', () => {
    for (const type of ['rifleInfantry', 'rocketInfantry', 'mainTank'] as const) {
      const { damagePerSecond, damageMultiplier } = VALUES.weapons[type];
      for (const targetType of ['rifleInfantry', 'mainTank'] as const) {
        const done = damageOver(60, unit(type, 'blue'), unit(targetType, 'red'));
        const expected = damagePerSecond * damageMultiplier[armourOf(targetType)];
        expect(done / 60).toBeCloseTo(expected, 5);
      }
    }
  });

  it('does as much damage from a damaged squad as from a full one (AC-UNT-002.3)', () => {
    for (const type of ['rifleInfantry', 'rocketInfantry'] as const) {
      const damaged = unit(type, 'blue');
      damaged.health = 1;
      const done = damageOver(10, damaged, unit('mainTank', 'red'));
      expect(done).toBeGreaterThan(0);
      expect(done).toBe(damageOver(10, unit(type, 'blue'), unit('mainTank', 'red')));
    }
  });

  it('never takes health below 0', () => {
    const target = unit('rifleInfantry', 'red');
    target.health = 1;
    fireAt(1, unit('mainTank', 'blue'), target);
    expect(target.health).toBe(0);
  });

  it('does nothing to its own faction, and is not a shot (AC-UNT-004.5)', () => {
    const shooter = unit('mainTank', 'blue');
    const friend = unit('rifleInfantry', 'blue');
    expect(fireAt(1, shooter, friend)).toBe(false);
    expect(friend.health).toBe(VALUES.units.rifleInfantry.health);
    expect(fireAt(1, shooter, unit('mainTank', 'red'))).toBe(true);
  });

  it('does nothing for a unit without a weapon', () => {
    const target = unit('rifleInfantry', 'red');
    expect(fireAt(1, unit('harvester', 'blue'), target)).toBe(false);
    expect(target.health).toBe(VALUES.units.rifleInfantry.health);
  });
});
