import type { ShotFired } from '../../game/events';
import { lungeForward, Recoil, recoilBack } from './recoil';

function fired(shooterId: number): ShotFired {
  return {
    type: 'fired',
    weapon: 'mainTank',
    faction: 'blue',
    shooterId,
    targetId: 2,
    fromX: 8,
    fromY: 10,
    toX: 12,
    toY: 10,
  };
}

describe('Recoil', () => {
  it('knows who fired, from the events of a tick', () => {
    const recoil = new Recoil();
    recoil.record([
      fired(1),
      {
        type: 'destroyed',
        kind: 'building',
        id: 3,
        buildingType: 'barracks',
        faction: 'red',
        x: 1,
        y: 1,
      },
      fired(4),
    ]);
    recoil.update(16);
    expect([1, 3, 4].map((id) => recoil.ageOf(id))).toEqual([0, undefined, 0]);
  });

  it('counts the time from the first frame that shows the shot', () => {
    const recoil = new Recoil();
    recoil.record([fired(1)]);
    // A slow frame before the first drawing doesn't use up the time.
    recoil.update(1000);
    expect(recoil.ageOf(1)).toBe(0);
    recoil.update(100);
    recoil.update(50);
    expect(recoil.ageOf(1)).toBe(150);
  });

  it('starts again when the same shooter fires again', () => {
    const recoil = new Recoil();
    recoil.record([fired(1)]);
    recoil.update(16);
    recoil.update(200);
    recoil.record([fired(1)]);
    recoil.update(100);
    expect(recoil.ageOf(1)).toBe(0);
  });

  it('forgets a shot once its animation of half a second is over', () => {
    const recoil = new Recoil();
    recoil.record([fired(1)]);
    recoil.update(16);
    recoil.update(499);
    expect(recoil.ageOf(1)).toBe(499);
    recoil.update(1);
    expect(recoil.ageOf(1)).toBeUndefined();
  });

  it('stands still while no time passes, as when the mission is paused', () => {
    const recoil = new Recoil();
    recoil.record([fired(1)]);
    recoil.update(0);
    recoil.update(0);
    expect(recoil.ageOf(1)).toBe(0);
  });
});

describe('recoilBack', () => {
  it('starts 3 art units back for a tank and loses 12% every 1/60 second', () => {
    expect(recoilBack('mainTank', 0)).toBe(3);
    expect(recoilBack('mainTank', 1000 / 60)).toBeCloseTo(3 * 0.88);
    // The same however the time is cut into frames.
    expect(recoilBack('mainTank', 100)).toBeCloseTo(3 * 0.88 ** 6);
  });

  it('is less for a scout vehicle, which fires five times a second', () => {
    expect(recoilBack('scoutVehicle', 0)).toBe(1);
    expect(recoilBack('scoutVehicle', 1000 / 60)).toBeCloseTo(0.88);
  });

  it('is most for a deployed mech, and nothing for a unit whose gun is no part of its own', () => {
    expect(recoilBack('mech', 0)).toBe(4);
    expect(recoilBack('arcBot', 0)).toBe(0);
  });

  it('is nothing without a shot', () => {
    expect(recoilBack('mainTank', undefined)).toBe(0);
  });
});

describe('lungeForward (AC-APP-005.7)', () => {
  const animals = [
    { type: 'nipper', far: 3, peak: 80, back: 250 },
    { type: 'slab', far: 5, peak: 150, back: 500 },
    { type: 'tamedBeast', far: 4, peak: 80, back: 300 },
    { type: 'chimera', far: 5, peak: 130, back: 500 },
  ] as const;

  it.each(animals)('is nothing for a $type without an attack', ({ type }) => {
    expect(lungeForward(type, undefined)).toBe(0);
  });

  it.each(animals)(
    'takes a $type from its place to $far art units after $peak ms, and back by $back ms',
    ({ type, far, peak, back }) => {
      expect(lungeForward(type, 0)).toBe(0);
      expect(lungeForward(type, peak)).toBeCloseTo(far);
      expect(lungeForward(type, back)).toBe(0);
      expect(lungeForward(type, back + 1)).toBe(0);
      expect(lungeForward(type, 10_000)).toBe(0);
      // Out all the way to the farthest, and back all the way from it.
      for (let age = 1; age < back; age++) {
        const [before, now] = [lungeForward(type, age - 1), lungeForward(type, age)];
        expect(now).toBeGreaterThan(0);
        expect(now).toBeLessThanOrEqual(far);
        if (age <= peak) expect(now).toBeGreaterThan(before);
        else expect(now).toBeLessThan(before);
      }
    },
  );

  it('has a slab back before its attack is forgotten', () => {
    const recoil = new Recoil();
    recoil.record([fired(1)]);
    recoil.update(0);
    recoil.update(499);
    // Almost at rest in the last frame that knows of it, so that it doesn't jump back.
    expect(lungeForward('slab', recoil.ageOf(1))).toBeLessThan(0.1);
  });

  it('throws artillery back, and lets it roll to its place again', () => {
    expect(lungeForward('artillery', 0)).toBeCloseTo(0);
    expect(lungeForward('artillery', 50)).toBeCloseTo(-3);
    expect(lungeForward('artillery', 300)).toBeLessThan(0);
    expect(lungeForward('artillery', 500)).toBe(0);
  });

  it('is nothing for a unit that is neither an animal nor artillery', () => {
    expect(lungeForward('mainTank', 80)).toBe(0);
    expect(lungeForward('rifleInfantry', 80)).toBe(0);
  });
});
