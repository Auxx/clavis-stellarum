import { describe, expect, it } from 'vitest';
import { type UnitType, VALUES } from '../values';
import { duel } from './duel';

/** Whether the first group beats the second, whichever faction each of them plays. */
function beats(first: UnitType[], second: UnitType[], seed = 1): boolean {
  const asBlue = duel(first, second, seed).winner === 'blue';
  const asRed = duel(second, first, seed).winner === 'red';
  expect(asRed).toBe(asBlue);
  return asBlue;
}

describe('matchups', () => {
  it('has one main tank beat one squad of rifle infantry (AC-UNT-005.2)', () => {
    expect(beats(['mainTank'], ['rifleInfantry'])).toBe(true);
  });

  it('has two squads of rocket infantry beat one main tank (AC-UNT-005.3)', () => {
    expect(beats(['rocketInfantry', 'rocketInfantry'], ['mainTank'])).toBe(true);
  });

  it('has one squad of rifle infantry beat one squad of rocket infantry (AC-UNT-005.4)', () => {
    expect(beats(['rifleInfantry'], ['rocketInfantry'])).toBe(true);
  });

  // Nothing in a duel is random so far. The seeds are for when something becomes so.
  it.each([1, 2, 3, 4, 5])(
    'has a scout vehicle beat rifle infantry only, with seed %i (AC-UNT-007.2)',
    (seed) => {
      expect(beats(['scoutVehicle'], ['rifleInfantry'], seed)).toBe(true);
      expect(beats(['rocketInfantry'], ['scoutVehicle'], seed)).toBe(true);
      expect(beats(['mainTank'], ['scoutVehicle'], seed)).toBe(true);
    },
  );

  it('has one arc bot beat one squad of any infantry (AC-UNT-009.3)', () => {
    expect(beats(['arcBot'], ['rifleInfantry'])).toBe(true);
    expect(beats(['arcBot'], ['rocketInfantry'])).toBe(true);
  });

  it('has one arc bot beat two squads of rifle infantry, but not three (AC-UNT-009.3)', () => {
    expect(beats(['arcBot'], ['rifleInfantry', 'rifleInfantry'])).toBe(true);
    expect(beats(['rifleInfantry', 'rifleInfantry', 'rifleInfantry'], ['arcBot'])).toBe(true);
  });

  it('has one main tank beat one arc bot (AC-UNT-009.3)', () => {
    expect(beats(['mainTank'], ['arcBot'])).toBe(true);
  });
});

describe('duel', () => {
  it('stops on the tick one side reaches zero health, and gives the units as they are then', () => {
    const { winner, ticks, units } = duel(['mainTank'], ['rifleInfantry']);
    expect(winner).toBe('blue');
    // 120 health at 15 a shot is 8 shots, on ticks 1, 21 and so on.
    expect(ticks).toBe(141);
    expect(units.map((unit) => unit.type)).toEqual(['mainTank', 'rifleInfantry']);
    expect(units[1]?.health).toBe(0);
    // The squad fired on ticks 1, 11 and so on up to 141: 15 shots of 1.5.
    expect(units[0]?.health).toBeCloseTo(VALUES.units.mainTank.health - 22.5, 8);
  });

  it('leaves destroyed units out: they stop firing, and the enemy moves on to the next', () => {
    // The tank fires at the first of two equal squads until it falls to the 7th
    // shot, on tick 121, then hits the second one on ticks 141, 161 and 181.
    // Both squads fire on ticks 1 to 121, and the second one alone on 151 and 181.
    const { winner, ticks, units } = duel(['rocketInfantry', 'rocketInfantry'], ['mainTank']);
    expect(winner).toBe('blue');
    expect(ticks).toBe(181);
    expect(units.map((unit) => unit.health)).toEqual([0, 55, 0]);
  });

  it('is a draw when both sides reach zero on the same tick', () => {
    const { winner, units } = duel(['mainTank'], ['mainTank']);
    expect(winner).toBeNull();
    expect(units.map((unit) => unit.health)).toEqual([0, 0]);
  });

  it('has each unit fire at the enemy it does most damage to', () => {
    // The rifles do more to the rockets than to the tank, though the tank comes first.
    const { units } = duel(['rifleInfantry'], ['mainTank', 'rocketInfantry']);
    expect(units[1]?.health).toBe(VALUES.units.mainTank.health);
    expect(units[2]?.health).toBeLessThan(VALUES.units.rocketInfantry.health);
  });

  it('refuses a fight that nobody can win', () => {
    expect(() => duel(['harvester'], ['mobileCamp'])).toThrow();
  });
});
