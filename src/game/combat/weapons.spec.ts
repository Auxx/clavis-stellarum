import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from '../clock';
import { UNIT_TYPES, VALUES, WEAPON_TYPES } from '../values';
import { ticksBetweenShots, weaponOf } from './weapons';

describe('weaponOf', () => {
  it('gives each fighting unit its own weapon, and the others none (REQ-UNT-001)', () => {
    const weapons = UNIT_TYPES.map((type) => [type, weaponOf(type)]);
    expect(Object.fromEntries(weapons)).toEqual({
      rifleInfantry: 'rifleInfantry',
      rocketInfantry: 'rocketInfantry',
      mainTank: 'mainTank',
      harvester: null,
      mobileCamp: null,
    });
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
