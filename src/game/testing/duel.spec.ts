import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { mutate } from '../units/living';
import { createUnit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { duel, duelAround, type Fighter } from './duel';
import { missionOn } from './units';

/** Whether the first group beats the second, whichever faction each of them plays. */
function beats(first: Fighter[], second: Fighter[], seed = 1): boolean {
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

  it('has one squad of rifle infantry beat one of augmented troopers (AC-UNT-014.3)', () => {
    expect(beats(['rifleInfantry'], ['augmentedTrooper'])).toBe(true);
  });

  it.each(['thickSkin', 'strongMuscles'] as const)(
    'has one squad of augmented troopers with %s beat one of rifle infantry (AC-UNT-014.3)',
    (mutation) => {
      const state = missionOn('B.......', ...Array<string>(6).fill('........'), '.......R');
      const trooper = createUnit(state, 'augmentedTrooper', 'green', 2.5, 3.5);
      const rifles = createUnit(state, 'rifleInfantry', 'blue', 4.5, 3.5);
      mutate(state, trooper, mutation);
      while (trooper.health > 0 && rifles.health > 0) tick(state);
      expect(rifles.health).toBe(0);
      expect(trooper.health).toBeGreaterThan(0);
    },
  );

  it.each(['rifleInfantry', 'rocketInfantry', 'augmentedTrooper', 'scoutVehicle'] as const)(
    'has one tamed beast beat a %s that it is beside (AC-UNT-015.2)',
    (type) => {
      expect(duelAround('tamedBeast', [type], 0.9).winner).toBe('blue');
    },
  );

  it('has one main tank beat a tamed beast that is beside it (AC-UNT-015.2)', () => {
    expect(duelAround('tamedBeast', ['mainTank'], 0.9).winner).toBe('red');
  });

  it('has one gun turret beat a beast beside it, and keep three quarters of its health (AC-UNT-015.2)', () => {
    const state = missionOn('B.......', ...Array<string>(6).fill('........'), '.......R');
    placeBuilding(state, 'fuelPlant', 'blue', 0, 5, { finished: true });
    const turret = placeBuilding(state, 'gunTurret', 'blue', 5, 2, { finished: true });
    const beast = createUnit(state, 'tamedBeast', 'green', 4.4, 2.5);
    while (beast.health > 0) tick(state);
    const { health } = VALUES.buildings.gunTurret;
    expect(turret.health).toBeLessThan(health);
    expect(turret.health).toBeGreaterThanOrEqual(0.75 * health);
  });

  it('has one mech that walks beat two squads of rifle infantry, and lose to two of rocket infantry (AC-UNT-011.7)', () => {
    expect(beats(['mech'], ['rifleInfantry', 'rifleInfantry'])).toBe(true);
    expect(beats(['rocketInfantry', 'rocketInfantry'], ['mech'])).toBe(true);
  });

  it('has one deployed mech beat one main tank or two squads of rocket infantry, but not three (AC-UNT-011.7)', () => {
    const rockets = (count: number) => Array<Fighter>(count).fill('rocketInfantry');
    expect(beats(['deployedMech'], ['mainTank'])).toBe(true);
    expect(beats(['deployedMech'], rockets(2))).toBe(true);
    expect(beats(rockets(3), ['deployedMech'])).toBe(true);
  });

  it('has a chimera beat three main tanks, but not five (AC-UNT-016.2)', () => {
    const tanks = (count: number) => Array<UnitType>(count).fill('mainTank');
    expect(duelAround('chimera', tanks(3), 1.4).winner).toBe('blue');
    expect(duelAround('chimera', tanks(5), 1.4).winner).toBe('red');
  });
});

describe('matchups with a shield carrier (AC-UNT-017.9)', () => {
  const tanks = (count: number) => Array<Fighter>(count).fill('mainTank');
  const covered = [...tanks(2), 'shieldCarrier'] as const satisfies Fighter[];

  it('has two main tanks with one beat two, and lose none', () => {
    expect(beats([...covered], tanks(2))).toBe(true);
    const { units } = duel([...covered], tanks(2));
    expect(units.slice(0, 3).every(({ health }) => health > 0)).toBe(true);
  });

  it('has them lose against four', () => {
    expect(beats(tanks(4), [...covered])).toBe(true);
  });

  it('has them beat three during an overcharge', () => {
    const endTick = secondsToTicks(VALUES.overcharge.length) + 1;
    const during = (faction: Faction) => (state: MissionState) => {
      state.surges[faction] = { kind: 'overcharge', endTick };
    };
    expect(duel([...covered], tanks(3), 1, during('blue')).winner).toBe('blue');
    expect(duel(tanks(3), [...covered], 1, during('red')).winner).toBe('red');
  });

  it('has three main tanks with one destroy two gun turrets, and nobody loses health', () => {
    const state = missionOn(
      'B...........',
      ...Array<string>(9).fill('............'),
      '...........R',
    );
    placeBuilding(state, 'fuelPlant', 'red', 9, 0, { finished: true });
    const turrets = [3, 6].map((y) =>
      placeBuilding(state, 'gunTurret', 'red', 7, y, { finished: true }),
    );
    const units = [
      ...[3.5, 5, 6.5].map((y) => createUnit(state, 'mainTank', 'blue', 4.5, y)),
      createUnit(state, 'shieldCarrier', 'blue', 3.5, 5),
    ];
    for (let i = 0; i < secondsToTicks(60) && turrets.some(({ health }) => health > 0); i++) {
      tick(state);
      for (const { type, health } of units) expect(health, type).toBe(VALUES.units[type].health);
    }
    expect(turrets.map(({ health }) => health)).toEqual([0, 0]);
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
