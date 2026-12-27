import type { FiringWeapon } from '../../game/combat/weapons';
import { placeBuilding } from '../../game/buildings/building';
import { missionOn } from '../../game/testing/units';
import { createUnit, type Unit, type UnitStore } from '../../game/units/unit';
import { type UnitType, VALUES } from '../../game/values';
import { TURRET_MUZZLE } from './building-sprites';
import { drawMuzzleFlashes, OVERCHARGED_FLASH } from './muzzle-flash';
import { FLASH_INK } from './palette';
import type { Shot } from './shots';
import { fakeCanvas } from './testing/fake-canvas';
import { TurretAim } from './turret-aim';
import { ART_SCALE, MUZZLE, soldierSlots } from './unit-sprites';

// The middle of the screen is (10, 10), at 20 pixels per tile.
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 400, height: 300 } };
type Shooter = Exclude<FiringWeapon, 'gunTurret'>;

/** A shot of a unit at (8, 10) towards a target 4 tiles below it. */
function shot(weapon: FiringWeapon, shooterId = 1, ageMs = 0): Shot {
  const event: Shot['event'] = {
    type: 'fired',
    weapon,
    faction: 'blue',
    shooterId,
    targetId: 99,
    fromX: 8,
    fromY: 10,
    toX: 8,
    toY: 14,
  };
  return { event, ageMs };
}

function unitOf(type: UnitType, rest: Partial<Unit> = {}): Unit {
  const store: UnitStore = { units: [], nextId: 1, bonuses: [] };
  return Object.assign(createUnit(store, type, 'blue', 11, 9), rest);
}

/** The flashes drawn: where their middles are, which way they point, and how large they are. */
function flashes(
  shots: readonly Shot[],
  units: readonly Unit[] = [],
  { alpha = 0, pixelRatio = 1, aim = new TurretAim() } = {},
) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawMuzzleFlashes(context, { bonuses: [] }, shots, units, aim, camera, alpha, pixelRatio);
  return screen.shapes.map(({ steps, transform: [a = 0, b = 0, , , x = 0, y = 0] }) => {
    const points = steps
      .filter((step) => step.startsWith('lineTo'))
      .map((step) => step.split(' ').slice(1).map(Number) as [number, number]);
    const radii = points.map((point) => Math.hypot(...point) * Math.hypot(a, b));
    return {
      x,
      y,
      angle: Math.atan2(b, a),
      points: points.length,
      radius: Math.max(...radii),
      inner: Math.min(...radii),
    };
  });
}

/** Where a muzzle is on the screen, for a shooter at a place in tiles. */
function muzzle(weapon: Shooter, x: number, y: number, angle: number, slot = { x: 0, y: 0 }) {
  const ahead = slot.x + MUZZLE[weapon].x;
  const aside = slot.y + MUZZLE[weapon].y;
  return {
    x: (x + ahead * Math.cos(angle) - aside * Math.sin(angle) - 10) * 20 + 200,
    y: (y + ahead * Math.sin(angle) + aside * Math.cos(angle) - 10) * 20 + 150,
  };
}

function expectAt(flash: { x: number; y: number } | undefined, at: { x: number; y: number }) {
  expect(flash?.x).toBeCloseTo(at.x);
  expect(flash?.y).toBeCloseTo(at.y);
}

describe('drawMuzzleFlashes (AC-APP-005.5)', () => {
  it.each(['mainTank', 'scoutVehicle'] as const)(
    'flashes at the end of the gun of a %s, the way its turret points',
    (type) => {
      const tank = unitOf(type, { turretAngle: 2, prevTurretAngle: 2, hullAngle: 1 });
      const [flash, ...others] = flashes([shot(type, tank.id)], [tank]);
      expect(others).toEqual([]);
      expectAt(flash, muzzle(type, 11, 9, 2));
      expect(flash?.angle).toBeCloseTo(2);
    },
  );

  it('flashes at the prongs of an arc bot, the way its hull faces', () => {
    const bot = unitOf('arcBot', { hullAngle: 1, prevHullAngle: 1, turretAngle: 2 });
    const [flash, ...others] = flashes([shot('arcBot', bot.id)], [bot]);
    expect(others).toEqual([]);
    expectAt(flash, muzzle('arcBot', 11, 9, 1));
    expect(flash?.angle).toBeCloseTo(1);
  });

  it('flashes once for a squad, at the weapon of its first soldier, the way the hull faces', () => {
    for (const type of ['rifleInfantry', 'rocketInfantry'] as const) {
      for (const soldiers of [1, 4]) {
        const squad = unitOf(type, {
          hullAngle: -1,
          prevHullAngle: -1,
          turretAngle: 2,
          health: (VALUES.units[type].health * soldiers) / 4,
        });
        const [flash, ...others] = flashes([shot(type, squad.id)], [squad]);
        expect(others).toEqual([]);
        expectAt(flash, muzzle(type, 11, 9, -1, soldierSlots(soldiers)[0]));
        expect(flash?.angle).toBeCloseTo(-1);
      }
    }
  });

  it('flashes at both guns of a mech that walks (AC-UNT-011.1)', () => {
    const mech = unitOf('mech', { hullAngle: 1, prevHullAngle: 1, turretAngle: 2 });
    const both = flashes([shot('mech', mech.id)], [mech]);
    expect(both).toHaveLength(2);
    const { x, y } = MUZZLE.mech;
    const places = [y, -y].map((aside) => ({
      x: (11 + x * Math.cos(1) - aside * Math.sin(1) - 10) * 20 + 200,
      y: (9 + x * Math.sin(1) + aside * Math.cos(1) - 10) * 20 + 150,
    }));
    const byX = (a: { x: number }, b: { x: number }) => a.x - b.x;
    places.sort(byX);
    both.sort(byX);
    places.forEach((place, i) => expectAt(both[i], place));
  });

  it('flashes at the end of the gun of a deployed mech, the way that points', () => {
    const mech = unitOf('mech', {
      hullAngle: 1,
      prevHullAngle: 1,
      turretAngle: 2,
      prevTurretAngle: 2,
      deployed: { readyTick: 0 },
    });
    const [flash, ...others] = flashes([shot('deployedMech', mech.id)], [mech]);
    expect(others).toEqual([]);
    expectAt(flash, muzzle('deployedMech', 11, 9, 2));
  });

  it('goes with a unit between two ticks', () => {
    const tank = unitOf('mainTank', { prevX: 10, prevTurretAngle: 0, turretAngle: 1 });
    const [flash] = flashes([shot('mainTank', tank.id)], [tank], { alpha: 0.5 });
    expectAt(flash, muzzle('mainTank', 10.5, 9, 0.5));
  });

  it('shows for 80 ms', () => {
    const tank = unitOf('mainTank');
    expect(flashes([shot('mainTank', tank.id, 79)], [tank])).toHaveLength(1);
    expect(flashes([shot('mainTank', tank.id, 80)], [tank])).toEqual([]);
  });

  it('draws the star of the art set, larger for rockets and tanks than for rifles', () => {
    const radius = (type: Exclude<Shooter, 'deployedMech'>) => {
      const unit = unitOf(type);
      const [flash] = flashes([shot(type, unit.id)], [unit]);
      expect(flash?.points).toBe(16);
      expect(flash?.inner).toBeCloseTo((flash?.radius ?? 0) * 0.55);
      return flash?.radius ?? 0;
    };
    expect(radius('mainTank')).toBeCloseTo(5 * ART_SCALE.mainTank * 20);
    expect(radius('rocketInfantry')).toBeCloseTo(5 * ART_SCALE.rocketInfantry * 20);
    expect(radius('rifleInfantry')).toBeCloseTo(2.6 * ART_SCALE.rifleInfantry * 20);
    expect(radius('rocketInfantry')).toBeGreaterThan(radius('rifleInfantry'));
    expect(radius('mainTank')).toBeGreaterThan(radius('rifleInfantry'));
  });

  it('draws it in the colour of the flash', () => {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawMuzzleFlashes(
      context,
      { bonuses: [] },
      [shot('mainTank')],
      [],
      new TurretAim(),
      camera,
      0,
      1,
    );
    expect(context.fillStyle).toBe(FLASH_INK);
  });

  it('flashes from where the shot was fired if the shooter is gone', () => {
    // Another unit is left, and one after it in the list.
    const others = [unitOf('mainTank', { id: 5 }), unitOf('rifleInfantry', { id: 6 })];
    for (const weapon of ['mainTank', 'rifleInfantry', 'rocketInfantry'] as const) {
      const [flash, ...rest] = flashes([shot(weapon, 3)], others);
      expect(rest).toEqual([]);
      expectAt(flash, muzzle(weapon, 8, 10, Math.PI / 2));
      expect(flash?.angle).toBeCloseTo(Math.PI / 2);
    }
  });

  it('flashes once for each shot of several shooters', () => {
    const units = [unitOf('mainTank', { id: 5 }), unitOf('rifleInfantry', { id: 6 })];
    const drawn = flashes(
      [shot('rifleInfantry', 6), shot('mainTank', 3), shot('mainTank', 5)],
      units,
    );
    expect(drawn).toHaveLength(3);
  });

  it('is placed and sized in device pixels on a sharp screen', () => {
    const tank = unitOf('mainTank');
    const [plain] = flashes([shot('mainTank', tank.id)], [tank]);
    const [sharp] = flashes([shot('mainTank', tank.id)], [tank], { pixelRatio: 2 });
    expect(sharp?.x).toBeCloseTo((plain?.x ?? 0) * 2);
    expect(sharp?.y).toBeCloseTo((plain?.y ?? 0) * 2);
    expect(sharp?.radius).toBeCloseTo((plain?.radius ?? 0) * 2);
  });

  it('leaves out flashes that are off the screen', () => {
    const far = unitOf('mainTank', { x: 30, prevX: 30 });
    expect(flashes([shot('mainTank', far.id)], [far])).toEqual([]);
    // The screen ends at x = 20, and this muzzle reaches in from just beyond it.
    const near = unitOf('mainTank', { x: 19.3, prevX: 19.3 });
    expect(flashes([shot('mainTank', near.id)], [near])).toHaveLength(1);
  });
});

describe('drawMuzzleFlashes for a gun turret', () => {
  /** A turret with its middle at (8.5, 10.5) that fires at a place, and its aim after one tick. */
  function fire(toX: number, toY: number, { destroyed = false } = {}) {
    const state = missionOn(`B${'.'.repeat(19)}`, ...Array<string>(19).fill('.'.repeat(20)));
    const turret = placeBuilding(state, 'gunTurret', 'blue', 8, 10, { finished: true });
    const { ageMs, event } = shot('gunTurret', turret.id);
    const fired = { event: { ...event, fromX: 8.5, fromY: 10.5, toX, toY }, ageMs };
    if (destroyed) state.buildings = [];
    state.events = [fired.event];
    const aim = new TurretAim();
    aim.record(state, 'blue');
    return { turret, aim, fired };
  }

  function barrels(angle: number) {
    return {
      x: (8.5 + TURRET_MUZZLE * Math.cos(angle) - 10) * 20 + 200,
      y: (10.5 + TURRET_MUZZLE * Math.sin(angle) - 10) * 20 + 150,
    };
  }

  it('flashes at the end of the barrels, the way they point and not the way the shot goes', () => {
    // Beyond the edge of its tile.
    expect(TURRET_MUZZLE).toBeGreaterThan(VALUES.buildings.gunTurret.size.width / 2);
    for (const [toX, toY] of [
      [8.5, 14.5],
      [4.5, 10.5],
      [11.5, 14.5],
    ] as const) {
      const { turret, aim, fired } = fire(toX, toY);
      for (const alpha of [0, 0.5]) {
        const angle = aim.angle(turret.id, alpha);
        const [flash, ...others] = flashes([fired], [], { aim, alpha });
        expect(others).toEqual([]);
        expectAt(flash, barrels(angle));
        expect(Math.cos((flash?.angle ?? 0) - angle)).toBeCloseTo(1);
        // As large as a tank's.
        expect(flash?.radius).toBeCloseTo(5 * ART_SCALE.mainTank * 20);
      }
    }
  });

  it('flashes the way the shot went if the turret was destroyed as it fired (D-9.17)', () => {
    const { aim, fired } = fire(8.5, 14.5, { destroyed: true });
    const [flash, ...others] = flashes([fired], [], { aim });
    expect(others).toEqual([]);
    expectAt(flash, barrels(Math.PI / 2));
    expect(flash?.angle).toBeCloseTo(Math.PI / 2);
  });

  it('is larger when the shot was overcharged (AC-BLD-008.5)', () => {
    const usual = shot('gunTurret', 1);
    const [weak] = flashes([usual]);
    const [strong] = flashes([{ ...usual, event: { ...usual.event, overcharged: true } }]);
    expect(OVERCHARGED_FLASH).toBeGreaterThan(1.3);
    expect(strong?.radius).toBeCloseTo((weak?.radius ?? 0) * OVERCHARGED_FLASH);
  });

  it('shows for 80 ms too', () => {
    expect(flashes([shot('gunTurret', 1, 79)])).toHaveLength(1);
    expect(flashes([shot('gunTurret', 1, 80)])).toEqual([]);
  });
});
