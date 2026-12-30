import { TICK_RATE } from '../../game/clock';
import type { UnitDestroyed } from '../../game/events';
import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit, type Unit } from '../../game/units/unit';
import { UNIT_TYPES, type UnitType, VALUES } from '../../game/values';
import { look } from '../../game/vision';
import {
  drawScorchMarks,
  drawTyreMarks,
  GroundMarks,
  SCORCH_LIMIT,
  TYRE_OPACITY,
  TYRE_SPACING,
  TYRE_STEPS,
} from './ground-marks';
import { PALETTE } from './palette';
import { fakeCanvas } from './testing/fake-canvas';
import { UnitMotion } from './unit-motion';

const VEHICLES = [
  'mainTank',
  'harvester',
  'mobileCamp',
  'scoutVehicle',
  'repairBot',
  'arcBot',
  'artillery',
  'shieldCarrier',
] as const;
const ON_FOOT = [
  'workers',
  'rifleInfantry',
  'rocketInfantry',
  'augmentedTrooper',
  'tamedBeast',
  'chimera',
] as const;

/** A mission without units, in which everything is in sight unless it is covered. */
function setUp({ covered = false } = {}) {
  const state = createMission({ scenario: { ...TEST_MISSION, uncovered: !covered }, seed: 1 });
  state.units = [];
  state.buildings = [];
  const motion = new UnitMotion();
  const marks = new GroundMarks();
  /** Ends a tick in which units went this far, in tiles. */
  const step = (moves: [Unit, number, number?][] = []) => {
    state.tick++;
    for (const unit of state.units) {
      unit.prevX = unit.x;
      unit.prevY = unit.y;
      unit.prevHullAngle = unit.hullAngle;
    }
    for (const [unit, dx, dy = 0] of moves) {
      unit.x += dx;
      unit.y += dy;
    }
    look(state);
    motion.record(state.units);
    marks.record(state, motion, 'blue');
    state.events = [];
  };
  const drive = (unit: Unit, ticks: number, dx: number, dy = 0) => {
    for (let i = 0; i < ticks; i++) step([[unit, dx, dy]]);
  };
  return { state, motion, marks, step, drive };
}

/** The marks, from the oldest. */
function listed<T>(ring: { length: number; at(index: number): T }): T[] {
  return Array.from({ length: ring.length }, (_, i) => ring.at(i));
}

function destroyed(unitType: UnitType, x = 24, y = 24, id = 1): UnitDestroyed {
  return { type: 'destroyed', kind: 'unit', id, unitType, faction: 'red', x, y };
}

describe('GroundMarks: tyre marks (AC-APP-005.6)', () => {
  it('adds a pair at even distances along the way of a vehicle, whatever its speed', () => {
    for (const dx of [0.03, 0.07, 0.1, -0.07]) {
      const { state, marks, drive } = setUp();
      const tank = createUnit(state, 'mainTank', 'blue', 24, 24);
      drive(tank, 40, dx);
      const xs = listed(marks.tyres).map(({ x }) => x);
      // One less at most, because it may be a hair short of the last one.
      const expected = Math.floor((40 * Math.abs(dx)) / TYRE_SPACING);
      expect(xs.length, String(dx)).toBeGreaterThanOrEqual(expected - 1);
      expect(xs.length, String(dx)).toBeLessThanOrEqual(expected);
      xs.forEach((x, i) => {
        expect(x).toBeCloseTo(24 + Math.sign(dx) * (i + 1) * TYRE_SPACING);
      });
    }
  });

  it('is farther apart than any vehicle goes in a tick', () => {
    for (const type of VEHICLES) {
      expect(VALUES.units[type].speed / TICK_RATE).toBeLessThan(TYRE_SPACING);
    }
  });

  it('turns them as the vehicle is turned', () => {
    const { state, marks, drive } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 24, 24);
    tank.hullAngle = tank.prevHullAngle = 1;
    drive(tank, 2, 0.1);
    const [mark] = listed(marks.tyres);
    expect(mark?.cos).toBeCloseTo(Math.cos(1));
    expect(mark?.sin).toBeCloseTo(Math.sin(1));
  });

  it('puts them as far apart as the tracks or wheels of each vehicle', () => {
    const side = (type: UnitType) => {
      const { state, marks, drive } = setUp();
      drive(createUnit(state, type, 'blue', 24, 24), 5, 0.05);
      return marks.tyres.at(0).side;
    };
    expect(side('mainTank')).toBeCloseTo(6.7 * 0.05);
    expect(side('harvester')).toBeCloseTo(7.7 * 0.05);
    expect(side('mobileCamp')).toBeCloseTo(9.2 * 0.06);
    expect(side('scoutVehicle')).toBeCloseTo(5.6 * 0.05);
    expect(side('repairBot')).toBeCloseTo(4.7 * 0.05);
  });

  it('adds none for infantry and beasts, or for a vehicle that stands and is nudged', () => {
    const { state, marks, drive } = setUp();
    for (const type of ON_FOOT) drive(createUnit(state, type, 'blue', 24, 24), 40, 0.07);
    drive(createUnit(state, 'mainTank', 'blue', 30, 24), 200, 0.002);
    expect(marks.tyres).toHaveLength(0);
  });

  it('keeps vehicles apart, and forgets those that are gone', () => {
    const { state, marks, step } = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 24, 24);
    const other = createUnit(state, 'harvester', 'blue', 24, 30);
    for (let i = 0; i < 2; i++) step([[tank, 0.1]]);
    step([[other, 0.1]]);
    expect(listed(marks.tyres).map(({ y }) => y)).toEqual([24]);
    state.units = [other];
    step([[other, 0.1]]);
    expect(listed(marks.tyres).map(({ y }) => y)).toEqual([24, 30]);
    expect(marks.followed).toBe(1);
  });
});

describe('GroundMarks: what they give away (AC-APP-005.6)', () => {
  it('leaves marks of an enemy only where the player sees it, and keeps those', () => {
    const { state, marks, drive } = setUp({ covered: true });
    const red = createUnit(state, 'mainTank', 'red', 24.5, 24.5);
    drive(red, 40, 0.1);
    expect(marks.tyres).toHaveLength(0);

    const scout = createUnit(state, 'mainTank', 'blue', 30.5, 24.5);
    const from = red.x;
    drive(red, 20, 0.1);
    const seen = marks.tyres.length;
    expect(seen).toBeGreaterThan(0);
    // Not where it went before it came into sight.
    for (const { x } of listed(marks.tyres)) expect(x).toBeGreaterThan(from);

    scout.x = scout.prevX = 60.5;
    drive(red, 40, 0.1);
    expect(marks.tyres).toHaveLength(seen);
  });

  it("leaves the player's own marks anywhere", () => {
    const { state, marks, drive } = setUp({ covered: true });
    drive(createUnit(state, 'harvester', 'blue', 24.5, 24.5), 10, 0.07);
    expect(marks.tyres.length).toBeGreaterThan(0);
  });
});

describe('GroundMarks: how long tyre marks last', () => {
  /** Seconds until the first marks are gone, while this many tanks keep driving. */
  function secondsWith(count: number, enemiesUnseen = 0): number {
    const { state, marks, step } = setUp({ covered: true });
    const tanks = Array.from({ length: count }, () => createUnit(state, 'mainTank', 'blue', 9, 9));
    const hidden = Array.from({ length: enemiesUnseen }, () =>
      createUnit(state, 'mainTank', 'red', 50, 50),
    );
    const driving = [...tanks, ...hidden];
    const drive = (dx: number) => step(driving.map((tank) => [tank, dx]));
    while (marks.tyres.length === 0) drive(0.1);
    // Elsewhere from now on, so that the first marks can be told from the rest.
    for (const tank of tanks) tank.y += 3;
    let ticks = 0;
    while (listed(marks.tyres).some(({ y }) => y === 9)) {
      drive(ticks % 40 < 20 ? 0.1 : -0.1);
      ticks++;
    }
    return ticks / TICK_RATE;
  }

  it('is 30 seconds for one vehicle, down to 5 for ten, and never less', () => {
    expect(secondsWith(1)).toBeCloseTo(30, 0);
    const five = secondsWith(5);
    expect(five).toBeGreaterThan(18);
    expect(five).toBeLessThan(20);
    expect(secondsWith(10)).toBeCloseTo(5, 0);
    expect(secondsWith(40)).toBeCloseTo(5, 0);
  });

  it('is not changed by enemies out of sight, which it would tell of', () => {
    expect(secondsWith(1, 12)).toBeCloseTo(30, 0);
  });

  it('reuses the places of marks that are gone', () => {
    const { state, marks, step } = setUp();
    const tanks = Array.from({ length: 10 }, () => createUnit(state, 'mainTank', 'blue', 9, 9));
    const places = new Set<unknown>();
    let most = 0;
    for (let i = 0; i < 60 * TICK_RATE; i++) {
      step(tanks.map((tank) => [tank, i % 40 < 20 ? 0.1 : -0.1]));
      most = Math.max(most, marks.tyres.length);
      for (const mark of listed(marks.tyres)) places.add(mark);
    }
    // The new marks of a tick are added before the old ones go.
    expect(places.size).toBeLessThanOrEqual(most + tanks.length);
  });
});

describe('GroundMarks: scorch marks (AC-APP-005.6)', () => {
  it('adds one where a vehicle was destroyed, and none for infantry, a beast or a building', () => {
    const { state, marks, step } = setUp();
    state.events = [
      ...ON_FOOT.map((type) => destroyed(type)),
      { ...destroyed('mainTank'), kind: 'building', buildingType: 'barracks', faction: 'red' },
      destroyed('mainTank', 20, 21),
    ];
    step();
    expect(listed(marks.scorches)).toMatchObject([{ x: 20, y: 21, tick: state.tick }]);
    step();
    expect(marks.scorches).toHaveLength(1);
  });

  it("leaves none for an enemy's out of sight, such as one that a flare destroyed", () => {
    const { state, marks, step } = setUp({ covered: true });
    state.events = [destroyed('scoutVehicle')];
    step();
    expect(marks.scorches).toHaveLength(0);
    state.events = [{ ...destroyed('scoutVehicle'), faction: 'blue' }];
    step();
    expect(marks.scorches).toHaveLength(1);
  });

  it('is all that a mech leaves, which walks', () => {
    const { state, marks, step, drive } = setUp();
    drive(createUnit(state, 'mech', 'blue', 24, 24), 40, 0.05);
    expect(marks.tyres).toHaveLength(0);
    state.events = [destroyed('mech')];
    step();
    expect(marks.scorches).toHaveLength(1);
  });

  it('is larger for a larger vehicle', () => {
    const radius = (type: UnitType) => {
      const { state, marks, step } = setUp();
      state.events = [destroyed(type)];
      step();
      return marks.scorches.at(0).radius;
    };
    expect(radius('mainTank')).toBeGreaterThan(0);
    expect(radius('harvester')).toBeGreaterThan(radius('mainTank'));
    expect(radius('mobileCamp')).toBeGreaterThan(radius('harvester'));
  });

  it('keeps the last ones', () => {
    const { state, marks, step } = setUp();
    for (let i = 0; i < SCORCH_LIMIT + 2; i++) {
      state.events = [destroyed('mainTank', i, 24, i)];
      step();
    }
    expect(listed(marks.scorches).map(({ x }) => x)).toEqual(
      Array.from({ length: SCORCH_LIMIT }, (_, i) => i + 2),
    );
  });
});

describe('drawing ground marks', () => {
  // The middle of the screen is (24, 24), at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 400, height: 300 } };

  function draw(marks: GroundMarks, tick: number, pixelRatio = 1) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawTyreMarks(() => context, marks, camera, pixelRatio);
    drawScorchMarks(context, marks.scorches, tick, camera, pixelRatio);
    return { shapes: screen.shapes, prints: screen.rects, inks: screen.rectInks, context };
  }

  /** The corners of a print on the screen, in device pixels. */
  function cornersOf(print: ReturnType<typeof draw>['prints'][number]): [number, number][] {
    const { x, y, width, height, transform } = print;
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = transform;
    return [
      [x, y],
      [x + width, y],
      [x, y + height],
      [x + width, y + height],
    ].map(([u = 0, v = 0]) => [a * u + c * v + e, b * u + d * v + f]);
  }

  function withTank(state: MissionState, x = 24, y = 24) {
    return createUnit(state, 'mainTank', 'blue', x, y);
  }

  it('draws a print on each side of the way', () => {
    const { state, marks, drive } = setUp();
    drive(withTank(state), 2, 0.1);
    for (const pixelRatio of [1, 2]) {
      const { shapes, prints, inks } = draw(marks, state.tick, pixelRatio);
      // Not as paths, which are slow to draw in such numbers.
      expect(shapes).toEqual([]);
      expect(inks).toEqual([PALETTE.tyreMark, PALETTE.tyreMark]);
      const corners = prints.flatMap(cornersOf);
      for (const [x, y] of corners) {
        // Half of a print's length of 1.3 units of the art set, each a pixel wide here.
        const middle = 200 + TYRE_SPACING * 20;
        expect(Math.abs(x / pixelRatio - middle)).toBeCloseTo(0.65);
        // The tracks are 6.7 units from the middle, and the print 3.6 wide.
        expect(Math.abs(Math.abs(y / pixelRatio - 150) - 6.7)).toBeCloseTo(1.8);
      }
      const above = corners.filter(([, y]) => y < 150 * pixelRatio);
      expect(above).toHaveLength(4);
    }
  });

  it('turns the prints with the vehicle', () => {
    const { state, marks, drive } = setUp();
    const tank = withTank(state);
    tank.hullAngle = tank.prevHullAngle = Math.PI / 2;
    drive(tank, 2, 0, 0.1);
    const corners = draw(marks, state.tick).prints.flatMap(cornersOf);
    expect(corners).toHaveLength(8);
    for (const [x, y] of corners) {
      expect(Math.abs(Math.abs(x - 200) - 6.7)).toBeCloseTo(1.8);
      expect(Math.abs(y - (150 + TYRE_SPACING * 20))).toBeCloseTo(0.65);
    }
  });

  it('draws every mark, and fades them in a few steps', () => {
    const { state, marks, drive, step } = setUp();
    drive(withTank(state), 30, 0.1);
    const opacities = new Set<number>();
    let last = Infinity;
    while (marks.tyres.length > 0) {
      const { prints } = draw(marks, state.tick);
      expect(prints).toHaveLength(marks.tyres.length * 2);
      const strongest = Math.max(...prints.map(({ alpha }) => alpha));
      expect(strongest).toBeLessThanOrEqual(last);
      last = strongest;
      for (const { alpha } of prints) opacities.add(alpha);
      step();
    }
    expect(opacities.size).toBe(TYRE_STEPS);
    expect(draw(marks, state.tick).prints).toEqual([]);
  });

  describe('fading (AC-APP-005.6)', () => {
    /**
     * Makes a mark for each tank as it starts to drive, and then has the tanks swing in place,
     * which ages the marks without making new ones. Returns the opacity of every print once the
     * marks are `records` ticks old, where the tick that makes them is the first.
     */
    function opacitiesAfter(count: number, records: number): number[] {
      const { state, marks, step } = setUp();
      const tanks = Array.from({ length: count }, (_, i) => withTank(state, 20, 20 + i));
      step(tanks.map((tank) => [tank, 0.2]));
      for (let i = 1; i < records; i++) {
        step(tanks.map((tank) => [tank, i % 2 ? -0.1 : 0.1]));
      }
      return draw(marks, state.tick).prints.map(({ alpha }) => alpha);
    }

    for (const [count, seconds] of [
      [1, 30],
      [10, 5],
    ] as const) {
      const life = seconds * TICK_RATE;
      const vehicles = `${count} vehicle${count === 1 ? '' : 's'}`;

      it(`is at full opacity when new, and at 74% of its life, for ${vehicles}`, () => {
        for (const records of [1, Math.round(life * 0.74)]) {
          const alphas = opacitiesAfter(count, records);
          expect(alphas).toHaveLength(2 * count);
          for (const alpha of alphas) expect(alpha).toBeCloseTo(TYRE_OPACITY);
        }
      });

      it(`has just begun to fade at 77% of its life for ${vehicles}`, () => {
        const alphas = opacitiesAfter(count, Math.round(life * 0.77));
        expect(alphas).toHaveLength(2 * count);
        for (const alpha of alphas) {
          expect(alpha).toBeLessThan(TYRE_OPACITY);
          expect(alpha).toBeGreaterThan(TYRE_OPACITY / 2);
        }
      });

      it(`is about half as opaque at 87.5% of its life for ${vehicles}`, () => {
        const alphas = opacitiesAfter(count, Math.round(life * 0.875));
        expect(alphas).toHaveLength(2 * count);
        for (const alpha of alphas) {
          expect(alpha).toBeGreaterThan(0);
          expect(alpha).toBeLessThan(TYRE_OPACITY);
          // Within one of the steps of opacity from half.
          expect(Math.abs(alpha - TYRE_OPACITY / 2)).toBeLessThanOrEqual(TYRE_OPACITY / TYRE_STEPS);
        }
      });

      it(`is not drawn at all at the end of its life for ${vehicles}`, () => {
        expect(opacitiesAfter(count, life)).toEqual([]);
      });
    }

    it('keeps a row of marks in order, from the oldest to the newest, though vehicles changed', () => {
      const { state, marks, step } = setUp();
      const tank = withTank(state, 14, 24);
      const swingers = Array.from({ length: 10 }, (_, i) => withTank(state, 20, 17 + i));
      // One vehicle drives, which leaves a row of marks of different ages...
      for (let i = 0; i < 150; i++) step([[tank, 0.02]]);
      // ...then ten swing in place, which ages the row six times as fast...
      for (let i = 0; i < 74; i++) step(swingers.map((swinger) => [swinger, i % 2 ? -0.1 : 0.1]));
      // ...and the one vehicle drives again, leaving new marks at full strength.
      for (let i = 0; i < 20; i++) step([[tank, 0.02]]);

      const alphas = draw(marks, state.tick).prints.map(({ alpha }) => alpha);
      expect(alphas.length).toBeGreaterThan(20);
      // Not vacuous: the row really goes from full strength to faint, in several steps.
      expect(new Set(alphas.map((alpha) => alpha.toFixed(3))).size).toBeGreaterThanOrEqual(3);
      expect(alphas[0]).toBeLessThan(TYRE_OPACITY / 2);
      expect(alphas.at(-1)).toBeCloseTo(TYRE_OPACITY);

      // Oldest first, a newer mark is never fainter.
      for (let i = 1; i < alphas.length; i++) {
        expect(alphas[i]).toBeGreaterThanOrEqual(alphas[i - 1] ?? 0);
      }
      const changes = alphas.filter((alpha, i) => i > 0 && alpha !== alphas[i - 1]).length;
      expect(changes).toBeLessThanOrEqual(5);
    });
  });

  it('never makes a mark stronger again when vehicles stop', () => {
    const { state, marks, step } = setUp();
    const tanks = Array.from({ length: 10 }, (_, i) => withTank(state, 20, 20 + i));
    for (let i = 0; i < 8 * TICK_RATE; i++) {
      step(tanks.map((tank) => [tank, i % 40 < 20 ? 0.1 : -0.1]));
    }
    const weakest = () => draw(marks, state.tick).prints[0]?.alpha ?? 0;
    const before = weakest();
    expect(before).toBeGreaterThan(0);
    for (const tank of tanks) tank.x = 60;
    for (let i = 0; i < 5; i++) step();
    expect(weakest()).toBeLessThanOrEqual(before);
  });

  it('skips marks that are off the screen', () => {
    const { state, marks, drive, step } = setUp();
    drive(withTank(state, 40, 24), 10, 0.1);
    drive(withTank(state, 24, 40), 10, 0.1);
    state.events = [destroyed('mainTank', 40, 24), destroyed('mainTank', 24, 10)];
    step();
    expect(marks.tyres.length).toBeGreaterThan(0);
    const { shapes, prints } = draw(marks, state.tick);
    expect([...shapes, ...prints]).toEqual([]);
  });

  it('draws a scorch mark where the vehicle stood, which fades and goes', () => {
    const { state, marks, step } = setUp();
    state.events = [destroyed('mainTank', 25, 23)];
    step();
    const { shapes, context } = draw(marks, state.tick, 2);
    expect(shapes.length).toBeGreaterThan(0);
    for (const { transform } of shapes) expect(transform.slice(4)).toEqual([440, 260]);
    expect(context.globalAlpha).toBe(1);
    const fade = 120 * TICK_RATE;
    const later = draw(marks, state.tick + fade / 2).shapes;
    expect(later[0]?.alpha).toBeCloseTo((shapes[0]?.alpha ?? 0) / 2);
    expect(draw(marks, state.tick + fade).shapes).toEqual([]);
  });

  it('draws older scorch marks fainter', () => {
    const { state, marks, step } = setUp();
    state.events = [destroyed('mainTank', 24, 24, 1), destroyed('mainTank', 26, 24, 2)];
    step();
    const { shapes } = draw(marks, state.tick);
    expect(shapes[0]?.alpha).toBeLessThan(shapes.at(-1)?.alpha ?? 0);
  });

  it('knows every type of unit', () => {
    expect([...VEHICLES, ...ON_FOOT, 'mech'].sort()).toEqual([...UNIT_TYPES].sort());
  });
});
