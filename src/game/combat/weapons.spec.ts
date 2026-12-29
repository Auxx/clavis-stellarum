import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from '../clock';
import { missionOn } from '../testing/units';
import { ALL_UNIT_TYPES, VALUES, WEAPON_TYPES } from '../values';
import {
  burstOf,
  hasTurret,
  isCharged,
  isFiringWeapon,
  rangeOf,
  shellOf,
  shortestRangeOf,
  startingRanges,
  ticksBetweenShots,
  weaponOf,
} from './weapons';

describe('weaponOf', () => {
  it('gives each fighting unit its own weapon, and the others none (REQ-UNT-001)', () => {
    const weapons = ALL_UNIT_TYPES.map((type) => [type, weaponOf({ type })]);
    expect(Object.fromEntries(weapons)).toEqual({
      rifleInfantry: 'rifleInfantry',
      rocketInfantry: 'rocketInfantry',
      mainTank: 'mainTank',
      harvester: null,
      mobileCamp: null,
      scoutVehicle: 'scoutVehicle',
      repairBot: null,
      arcBot: 'arcBot',
      mech: 'mech',
      artillery: 'artillery',
      augmentedTrooper: 'augmentedTrooper',
      tamedBeast: 'tamedBeast',
      chimera: 'chimera',
      shieldCarrier: null,
      workers: null,
      nipper: 'nipper',
      slab: 'slab',
    });
  });
});

describe('hasTurret', () => {
  it('is so for main tanks and scout vehicles only (AC-UNT-004.3)', () => {
    expect(ALL_UNIT_TYPES.filter((type) => hasTurret({ type }))).toEqual([
      'mainTank',
      'scoutVehicle',
    ]);
  });
});

describe('isFiringWeapon', () => {
  it('is so for every weapon but the bites', () => {
    const bites = WEAPON_TYPES.filter((weapon) => !isFiringWeapon(weapon));
    expect(bites).toEqual(['tamedBeast', 'chimera', 'nipper', 'slab']);
  });
});

describe('shellOf and shortestRangeOf (REQ-UNT-012)', () => {
  it('are there for artillery only', () => {
    expect(WEAPON_TYPES.filter((weapon) => shellOf(weapon))).toEqual(['artillery']);
    expect(WEAPON_TYPES.filter((weapon) => shortestRangeOf(weapon) > 0)).toEqual(['artillery']);
  });
});

describe('burstOf', () => {
  it('is there for the arc bot only (REQ-UNT-009)', () => {
    expect(WEAPON_TYPES.filter((weapon) => burstOf(weapon))).toEqual(['arcBot']);
  });
});

describe('isCharged', () => {
  it('is so until the last shot of a burst, and again after the time to recharge (AC-UNT-009.1)', () => {
    const nextShotTick = 50;
    expect(isCharged({ nextShotTick: 0 }, 0)).toBe(true);
    expect(isCharged({ nextShotTick, burstShotsLeft: 1 }, 49)).toBe(true);
    expect(isCharged({ nextShotTick }, 49)).toBe(false);
    expect(isCharged({ nextShotTick }, 50)).toBe(true);
  });
});

describe('ticksBetweenShots', () => {
  it('is the time between shots from VALUES, in ticks', () => {
    for (const weapon of WEAPON_TYPES) {
      const ticks = secondsToTicks(VALUES.weapons[weapon].timeBetweenShots);
      expect(ticksBetweenShots(weapon)).toBe(ticks);
    }
    expect(ticksBetweenShots('mainTank')).toBe(TICK_RATE);
  });
});

describe('rangeOf', () => {
  const newMission = () => missionOn('B...........', '...........R');

  it('is the range from VALUES in a new mission', () => {
    const state = newMission();
    for (const weapon of WEAPON_TYPES) {
      expect(rangeOf(state, weapon)).toBe(VALUES.weapons[weapon].range);
    }
    expect(state.ranges).toEqual(startingRanges());
  });

  it('can change in one mission without changing VALUES or another mission', () => {
    const before = JSON.parse(JSON.stringify(VALUES.weapons)) as typeof VALUES.weapons;
    const state = newMission();
    const other = newMission();
    state.ranges.mainTank = 9;
    expect(rangeOf(state, 'mainTank')).toBe(9);
    expect(rangeOf(other, 'mainTank')).toBe(before.mainTank.range);
    expect(rangeOf(newMission(), 'mainTank')).toBe(before.mainTank.range);
    expect(VALUES.weapons).toEqual(before);
  });
});
