import { describe, expect, it } from 'vitest';
import { weaponOf } from '../combat/weapons';
import { ALL_UNIT_TYPES, ANIMAL_TYPES, type UnitType, VALUES } from '../values';
import { UNIT_RADIUS } from './unit-sizes';

/** What bites, and so has to come right up to its target. */
const BITERS = ['tamedBeast', 'chimera', 'nipper', 'slab'] as const satisfies UnitType[];
/** Of one side only, so that none of them ever attacks another. */
const SIDES: readonly (readonly UnitType[])[] = [['tamedBeast', 'chimera'], ANIMAL_TYPES];

describe('the room a unit takes', () => {
  it.each(BITERS)('lets a %s get near enough to bite any enemy', (biter) => {
    const weapon = weaponOf({ type: biter });
    if (!weapon) throw new Error('no weapon');
    for (const type of ALL_UNIT_TYPES) {
      if (SIDES.some((side) => side.includes(biter) && side.includes(type))) continue;
      const touching = UNIT_RADIUS[biter] + UNIT_RADIUS[type];
      expect(touching, type).toBeLessThan(VALUES.weapons[weapon].range);
    }
  });

  it('is most for a chimera (AC-UNT-016.4)', () => {
    for (const type of ALL_UNIT_TYPES) {
      if (type !== 'chimera') expect(UNIT_RADIUS.chimera, type).toBeGreaterThan(UNIT_RADIUS[type]);
    }
  });
});
