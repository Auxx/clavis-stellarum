import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import type { Faction } from '../faction';
import { type Building, placeBuilding } from '../buildings/building';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { ALL_UNIT_TYPES, UNIT_TYPES, type UnitType, VALUES, WEAPON_TYPES } from '../values';
import {
  armourOf,
  damageBuilding,
  damagePerShot,
  damageToUnit,
  fireAt,
  targetKindOf,
} from './damage';
import { ticksBetweenShots } from './weapons';

const NONE = { bonuses: [] };

/** What firing goes by, at a tick, without research. */
const at = (tick: number) => ({ ...NONE, tick });

function unit(type: UnitType, faction: Faction): Unit {
  return createUnit({ units: [], nextId: 1, bonuses: [] }, type, faction, 5, 5);
}

/** The health the target loses while the shooter fires at it on every tick for some seconds. */
function damageOver(seconds: number, shooter: Unit, target: Unit): number {
  target.health = 1_000_000;
  for (let tick = 1; tick <= seconds * TICK_RATE; tick++) fireAt(at(tick), shooter, target);
  return 1_000_000 - target.health;
}

describe('armourOf', () => {
  it('is light for infantry, the scout vehicle, artillery, the bots, the tamed beast and the nipper, and heavy for the others (REQ-UNT-001, REQ-UNT-016, REQ-WLD-002)', () => {
    const armour = ALL_UNIT_TYPES.map((type) => [type, armourOf(type)]);
    expect(Object.fromEntries(armour)).toEqual({
      rifleInfantry: 'light',
      rocketInfantry: 'light',
      mainTank: 'heavy',
      harvester: 'heavy',
      mobileCamp: 'heavy',
      scoutVehicle: 'light',
      repairBot: 'light',
      arcBot: 'light',
      mech: 'heavy',
      artillery: 'light',
      augmentedTrooper: 'light',
      tamedBeast: 'light',
      chimera: 'heavy',
      shieldCarrier: 'heavy',
      workers: 'light',
      nipper: 'light',
      slab: 'heavy',
    });
  });
});

describe('targetKindOf', () => {
  it('tells infantry and light vehicles apart, though both have light armour (D-33.3)', () => {
    const kinds = ALL_UNIT_TYPES.map((type) => [type, targetKindOf(type)]);
    expect(Object.fromEntries(kinds)).toEqual({
      rifleInfantry: 'infantry',
      rocketInfantry: 'infantry',
      mainTank: 'heavy',
      harvester: 'heavy',
      mobileCamp: 'heavy',
      scoutVehicle: 'lightVehicle',
      repairBot: 'lightVehicle',
      arcBot: 'lightVehicle',
      mech: 'heavy',
      artillery: 'lightVehicle',
      augmentedTrooper: 'infantry',
      tamedBeast: 'infantry',
      chimera: 'heavy',
      shieldCarrier: 'heavy',
      workers: 'infantry',
      nipper: 'infantry',
      slab: 'heavy',
    });
  });
});

describe('damagePerShot', () => {
  // Damage per second on infantry, a light vehicle, heavy armour and a building, from values.md.
  it.each([
    ['rifleInfantry', [12, 12, 3, 3]],
    ['rocketInfantry', [9.6, 24, 24, 24]],
    ['mainTank', [15, 30, 30, 30]],
    ['gunTurret', [25, 25, 25, 0]],
    ['scoutVehicle', [14, 8.4, 2.1, 2.1]],
    ['augmentedTrooper', [11, 11, 2.75, 2.75]],
    ['tamedBeast', [30, 30, 9, 12]],
    ['chimera', [90, 90, 90, 90]],
    ['nipper', [8, 4, 2, 2]],
    ['slab', [40, 40, 40, 40]],
  ] as const)(
    'spreads the damage of %s in the table over its shots (AC-UNT-005.1)',
    (weapon, row) => {
      const shotsPerSecond = TICK_RATE / ticksBetweenShots(weapon);
      (['infantry', 'lightVehicle', 'heavy', 'building'] as const).forEach((target, i) => {
        const perSecond = damagePerShot(NONE, weapon, 'blue', target) * shotsPerSecond;
        expect(perSecond, target).toBeCloseTo(row[i] ?? NaN, 8);
      });
    },
  );

  it('differs by target: a rifle shot does 6 to infantry and 1.5 to heavy armour', () => {
    expect(damagePerShot(NONE, 'rifleInfantry', 'blue', 'infantry')).toBeCloseTo(6, 8);
    expect(damagePerShot(NONE, 'rifleInfantry', 'blue', 'heavy')).toBeCloseTo(1.5, 8);
    expect(damagePerShot(NONE, 'rifleInfantry', 'blue', 'building')).toBeCloseTo(1.5, 8);
  });

  it('is that of one shot for an arc bot: 40, 40, 30 and 20 (REQ-UNT-009)', () => {
    const damage = (['infantry', 'lightVehicle', 'heavy', 'building'] as const).map((target) =>
      damagePerShot(NONE, 'arcBot', 'blue', target),
    );
    // Exactly, because three of them have to destroy a squad of rifle infantry.
    expect(damage).toEqual([40, 40, 30, 20]);
  });

  it('is nothing from a gun turret to a building', () => {
    expect(damagePerShot(NONE, 'gunTurret', 'blue', 'building')).toBe(0);
  });
});

describe('damageToUnit', () => {
  it('depends on the kind of unit that is hit (AC-UNT-005.1)', () => {
    for (const type of UNIT_TYPES) {
      const damage = damageToUnit(NONE, 'rocketInfantry', 'blue', unit(type, 'red'));
      expect(damage).toBe(damagePerShot(NONE, 'rocketInfantry', 'blue', targetKindOf(type)));
      expect(damage).toBeGreaterThan(0);
    }
  });

  it("is always 0 to a unit of the shooter's own faction (AC-UNT-004.5)", () => {
    for (const faction of ['blue', 'red'] as const) {
      for (const weapon of WEAPON_TYPES) {
        for (const type of UNIT_TYPES) {
          expect(damageToUnit(NONE, weapon, faction, unit(type, faction))).toBe(0);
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
    // 6 a shot at 25%, 36 at 100%, 30 at 100%, nothing from a gun turret, 2.8 at 15%, 40 at 50%,
    // 2.5 at 20%, 50 at 100%, 96 at 150%, 5.5 at 25%, 15 at 40%, 90 at 100%, 4 at 25%, and 40 at 100%.
    const damage = {
      rifleInfantry: 1.5,
      rocketInfantry: 36,
      mainTank: 30,
      gunTurret: 0,
      scoutVehicle: 0.42,
      arcBot: 20,
      mech: 0.5,
      deployedMech: 50,
      artillery: 144,
      augmentedTrooper: 1.375,
      tamedBeast: 6,
      chimera: 90,
      nipper: 1,
      slab: 40,
    };
    for (const weapon of WEAPON_TYPES) {
      const target = barracks('red');
      damageBuilding(NONE, weapon, 'blue', target);
      expect(full - target.health, weapon).toBeCloseTo(damage[weapon], 8);
    }
  });

  it("does nothing to the shooter's own faction (AC-UNT-004.5)", () => {
    const target = barracks('blue');
    damageBuilding(NONE, 'mainTank', 'blue', target);
    expect(target.health).toBe(VALUES.buildings.barracks.health);
  });

  it('never takes health below 0', () => {
    const target = barracks('red');
    target.health = 1;
    damageBuilding(NONE, 'mainTank', 'blue', target);
    expect(target.health).toBe(0);
  });
});

describe('fireAt', () => {
  it('fires at once, then again only when the time between shots has passed', () => {
    const shooter = unit('rifleInfantry', 'blue');
    const target = unit('mobileCamp', 'red');
    const shots: number[] = [];
    for (let tick = 7; tick < 40; tick++) {
      if (fireAt(at(tick), shooter, target)) shots.push(tick);
    }
    // 0.5 seconds is 10 ticks.
    expect(shots).toEqual([7, 17, 27, 37]);
    const perShot = damagePerShot(NONE, 'rifleInfantry', 'blue', 'heavy');
    expect(target.health).toBeCloseTo(VALUES.units.mobileCamp.health - 4 * perShot, 8);
  });

  it('does not save up shots while it has nothing to fire at', () => {
    const shooter = unit('mainTank', 'blue');
    const target = unit('mobileCamp', 'red');
    expect(fireAt(at(1), shooter, target)).toBe(true);
    expect(fireAt(at(500), shooter, target)).toBe(true);
    expect(fireAt(at(501), shooter, target)).toBe(false);
  });

  it('does not make a new target wait less: the time between shots belongs to the shooter', () => {
    const shooter = unit('mainTank', 'blue');
    const second = unit('mainTank', 'red');
    expect(fireAt(at(1), shooter, unit('mainTank', 'red'))).toBe(true);
    expect(fireAt(at(2), shooter, second)).toBe(false);
    expect(second.health).toBe(VALUES.units.mainTank.health);
  });

  it('does the damage per second in the table on average (AC-UNT-005.1)', () => {
    for (const type of ['rifleInfantry', 'rocketInfantry', 'mainTank', 'scoutVehicle'] as const) {
      const { damagePerSecond, damageMultiplier } = VALUES.weapons[type];
      for (const targetType of ['rifleInfantry', 'scoutVehicle', 'mainTank'] as const) {
        const done = damageOver(60, unit(type, 'blue'), unit(targetType, 'red'));
        const expected = damagePerSecond * damageMultiplier[targetKindOf(targetType)];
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
    fireAt(at(1), unit('mainTank', 'blue'), target);
    expect(target.health).toBe(0);
  });

  it('does nothing to its own faction, and is not a shot (AC-UNT-004.5)', () => {
    const shooter = unit('mainTank', 'blue');
    const friend = unit('rifleInfantry', 'blue');
    expect(fireAt(at(1), shooter, friend)).toBe(false);
    expect(friend.health).toBe(VALUES.units.rifleInfantry.health);
    expect(fireAt(at(1), shooter, unit('mainTank', 'red'))).toBe(true);
  });

  it('does nothing for a unit without a weapon', () => {
    const target = unit('rifleInfantry', 'red');
    expect(fireAt(at(1), unit('harvester', 'blue'), target)).toBe(false);
    expect(target.health).toBe(VALUES.units.rifleInfantry.health);
  });
});
