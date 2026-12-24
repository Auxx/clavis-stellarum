import type { ShotFired } from '../../game/events';
import { Recoil, recoilBack } from './recoil';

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

  it('is nothing without a shot', () => {
    expect(recoilBack('mainTank', undefined)).toBe(0);
  });
});
