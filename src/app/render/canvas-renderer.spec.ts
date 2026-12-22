import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import type { Faction } from '../../game/faction';
import { createUnit, type Unit } from '../../game/units/unit';
import type { UnitType } from '../../game/values';
import { CanvasRenderer } from './canvas-renderer';
import { SHADOW_OPACITY } from './palette';
import type { FrameInput } from './renderer';
import { MARK_HEIGHT, SHADE_OFFSET, SHADOW_OFFSET, TOP_OFFSET } from './unit-sprites';
import { fakeCanvas, fakeCanvasFactory } from './testing/fake-canvas';

describe('CanvasRenderer', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp(playerFaction?: Faction) {
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      playerFaction,
    );
    return { ...screen, renderer };
  }

  it('sizes the canvas in whole device pixels', () => {
    const { canvas, renderer } = setUp();
    renderer.resize(160, 120, 1);
    expect([canvas.width, canvas.height]).toEqual([160, 120]);
    renderer.resize(161, 121, 1.5);
    expect([canvas.width, canvas.height]).toEqual([242, 182]);
  });

  it('scales drawing by the device pixel ratio', () => {
    const { images, renderer } = setUp();
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: noUnits(),
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      shots: [],
      explosions: [],
    });
    expect(images).toMatchObject([{ x: -80, y: -100, width: 320, height: 320 }]);

    images.length = 0;
    renderer.resize(160, 120, 3);
    renderer.render({
      camera,
      state: noUnits(),
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      shots: [],
      explosions: [],
    });
    expect(images).toMatchObject([{ x: -240, y: -300, width: 960, height: 960 }]);
  });
});

function noUnits(): MissionState {
  const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
  mission.units = [];
  return mission;
}

describe('CanvasRenderer marks', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function draw(frame: Pick<FrameInput, 'marks' | 'box' | 'selected'>, pixelRatio = 1) {
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
    );
    renderer.resize(160, 120, pixelRatio);
    renderer.render({ camera, state: noUnits(), alpha: 0, shots: [], explosions: [], ...frame });
    return screen;
  }

  const moveMark = { kind: 'move', x: 25, y: 23, ageMs: 0 } as const;

  it('draws a mark where the order goes, at the same size on every screen (AC-CTL-002.3)', () => {
    const { shapes } = draw({ marks: [moveMark], box: undefined, selected: new Set<number>() });
    expect(shapes.length).toBeGreaterThan(0);
    // One tile right of and above the middle of the screen.
    expect(shapes[0]?.transform).toEqual([1, 0, 0, 1, 100, 40]);
    const sharp = draw({ marks: [moveMark], box: undefined, selected: new Set<number>() }, 2);
    expect(sharp.shapes[0]?.transform).toEqual([2, 0, 0, 2, 200, 80]);
  });

  it('draws the shots over the map', () => {
    const event = {
      type: 'fired',
      weapon: 'mainTank',
      faction: 'blue',
      shooterId: 1,
      targetId: 2,
      fromX: 23,
      fromY: 24,
      toX: 25,
      toY: 24,
    } as const;
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: () => undefined,
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: noUnits(),
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      shots: [{ event, ageMs: 0 }],
      explosions: [],
    });
    expect(screen.shapes.length).toBeGreaterThan(0);
  });

  it('draws the explosions over the map', () => {
    const event = {
      type: 'destroyed',
      kind: 'unit',
      id: 1,
      unitType: 'mainTank',
      faction: 'red',
      x: 24,
      y: 24,
    } as const;
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: () => undefined,
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: noUnits(),
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      shots: [],
      explosions: [{ event, ageMs: 0 }],
    });
    expect(screen.shapes.length).toBeGreaterThan(0);
  });

  it('draws different shapes for moving and attacking (AC-CTL-002.3)', () => {
    const steps = (kind: 'move' | 'attack') =>
      draw({
        marks: [{ ...moveMark, kind }],
        box: undefined,
        selected: new Set<number>(),
      }).shapes.map((shape) => shape.steps);
    expect(steps('attack').length).toBeGreaterThan(0);
    expect(steps('move')).not.toEqual(steps('attack'));
  });

  it('fades a mark as it gets older (AC-CTL-002.3)', () => {
    const opacity = (ageMs: number) =>
      draw({ marks: [{ ...moveMark, ageMs }], box: undefined, selected: new Set<number>() })
        .shapes[0]?.alpha;
    expect(opacity(0)).toBe(1);
    expect(opacity(250)).toBeCloseTo(0.5);
    expect(opacity(499)).toBeLessThan(0.01);
  });

  it('draws the selection box between its corners, whichever way it was drawn (AC-CTL-001.2)', () => {
    const box = { from: { x: 90, y: 20 }, to: { x: 30, y: 70 } };
    const { rects } = draw({ marks: [], box, selected: new Set<number>() }, 2);
    expect(rects.at(-1)).toMatchObject({
      x: 30,
      y: 20,
      width: 60,
      height: 50,
      transform: [2, 0, 0, 2, 0, 0],
    });
    expect(draw({ marks: [], box: undefined, selected: new Set<number>() }).rects).toHaveLength(1);
  });
});

describe('CanvasRenderer units', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  /** With a stub that reaches half a tile, sprites are 23 pixels wide at this zoom. */
  const SCALE = 20 / 23;

  function setUp(units: Partial<Unit>[], playerFaction?: Faction, pixelRatio = 1) {
    const mission = noUnits();
    for (const { type, faction, x, y, ...rest } of units as (Partial<Unit> & {
      type: UnitType;
      faction: Faction;
      x: number;
      y: number;
    })[]) {
      Object.assign(createUnit(mission, type, faction, x, y), rest);
    }
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      { draw: () => undefined, reach: () => 0.5 },
      playerFaction,
    );
    renderer.resize(camera.viewport.width, camera.viewport.height, pixelRatio);
    return {
      /** The sprites drawn in a frame, in order. */
      sprites(alpha = 0) {
        screen.images.length = 0;
        renderer.render({
          camera,
          state: mission,
          alpha,
          marks: [],
          box: undefined,
          selected: new Set<number>(),
          shots: [],
          explosions: [],
        });
        return screen.images
          .filter((image) => (image.source as HTMLCanvasElement).width < 100)
          .map(({ transform: [a = 0, b = 0, , , e = 0, f = 0], alpha: opacity }) => ({
            angle: Math.atan2(b, a),
            scale: Math.hypot(a, b),
            x: e,
            y: f,
            opacity,
          }));
      },
    };
  }

  const rifle = { type: 'rifleInfantry', faction: 'blue' } as const;

  it('draws a unit where it is on the screen, with its shadow first', () => {
    const { sprites } = setUp([{ ...rifle, x: 22, y: 25 }]);
    const [shadow, shade, body, top] = sprites();
    expect(body).toMatchObject({ x: 40, y: 80, angle: 0 });
    expect(body?.scale).toBeCloseTo(SCALE);
    expect(shadow?.opacity).toBe(SHADOW_OPACITY);
    expect(shade?.opacity).toBe(1);
    expect(body?.opacity).toBe(1);
    expect(top?.opacity).toBe(1);
  });

  it('blends the position and the angles by alpha', () => {
    const { sprites } = setUp([
      {
        type: 'mainTank',
        faction: 'blue',
        x: 22,
        y: 25,
        prevX: 21,
        prevY: 23,
        prevHullAngle: Math.PI * 1.9,
        hullAngle: Math.PI * 0.1,
        prevTurretAngle: 0,
        turretAngle: 1,
      },
    ]);
    // The shadow, shade, body and top of the hull, then those of the turret.
    const [, , hull, , , , turret] = sprites(0.5);
    expect(hull?.x).toBeCloseTo(30);
    expect(hull?.y).toBeCloseTo(60);
    // From 342° to 18° is through 0°, so halfway is 0°. Not 180°.
    expect(hull?.angle).toBeCloseTo(0);
    expect(turret?.angle).toBeCloseTo(0.5);
  });

  it('turns the shadow, the shade and the top with the unit but keeps their offsets fixed', () => {
    const at = { x: 22, y: 21 };
    for (const angle of [0, 1, 2.5, -2]) {
      const { sprites } = setUp([{ ...rifle, ...at, hullAngle: angle, prevHullAngle: angle }]);
      const [shadow, shade, body, top] = sprites();
      for (const sprite of [shadow, shade, body, top]) expect(sprite?.angle).toBeCloseTo(angle);
      expect((shadow?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(SHADOW_OFFSET.hull.x * 20);
      expect((shadow?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(SHADOW_OFFSET.hull.y * 20);
      expect((shade?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(SHADE_OFFSET.hull.x * 20);
      expect((shade?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(SHADE_OFFSET.hull.y * 20);
      expect((top?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(TOP_OFFSET.hull.x * 20);
      expect((top?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(TOP_OFFSET.hull.y * 20);
    }
  });

  it('scales offsets with the device pixel ratio', () => {
    const { sprites } = setUp([{ ...rifle, x: 22, y: 21 }], undefined, 2);
    const [shadow, , body] = sprites();
    expect((shadow?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(SHADOW_OFFSET.hull.x * 40);
    expect(body?.x).toBeCloseTo(80);
  });

  it('draws a tank as a hull and a turret that turn on their own', () => {
    const turned = setUp([
      {
        type: 'mainTank',
        faction: 'blue',
        x: 22,
        y: 21,
        hullAngle: 0.3,
        prevHullAngle: 0.3,
        turretAngle: 2,
        prevTurretAngle: 2,
      },
    ]).sprites();
    // The shadow, shade, body and top of the hull, then those of the turret.
    expect(turned.map(({ angle }) => Math.round(angle * 10) / 10)).toEqual([
      0.3, 0.3, 0.3, 0.3, 2, 2, 2, 2,
    ]);
  });

  it('lets the shadow of a turret fall on its hull', () => {
    const { sprites } = setUp([{ type: 'mainTank', faction: 'blue', x: 22, y: 21 }]);
    const opacities = sprites().map(({ opacity }) => opacity);
    expect(opacities).toEqual([SHADOW_OPACITY, 1, 1, 1, SHADOW_OPACITY, 1, 1, 1]);
  });

  it('draws no shadow on the ground over another unit, and no unit over a mark', () => {
    const { sprites } = setUp([
      { type: 'rifleInfantry', faction: 'red', x: 25, y: 25 },
      { ...rifle, x: 25, y: 24 },
    ]);
    const drawn = sprites();
    const opacities = drawn.map(({ opacity }) => opacity);
    expect(opacities).toEqual([SHADOW_OPACITY, SHADOW_OPACITY, 1, 1, 1, 1, 1, 1, 1]);
    // The red squad's mark comes after the blue squad, which is drawn later than its own.
    const mark = drawn[8];
    expect(mark?.x).toBeCloseTo(100);
    expect(mark?.y).toBeCloseTo((25 - MARK_HEIGHT.rifleInfantry - 21) * 20);
  });

  it('marks enemies with a mark that stays upright, and friends with none', () => {
    const units = [
      { ...rifle, x: 21, y: 21, hullAngle: 1, prevHullAngle: 1 },
      { type: 'rifleInfantry', faction: 'red', x: 25, y: 25, hullAngle: 1, prevHullAngle: 1 },
    ] as const;
    const { sprites } = setUp([...units]);
    const drawn = sprites();
    // Two shadows, and a shade, a body and a top for each, then the one mark.
    expect(drawn).toHaveLength(9);
    const mark = drawn[8];
    expect(mark?.angle).toBe(0);
    expect(mark?.x).toBeCloseTo((25 - 20) * 20);
    expect(mark?.y).toBeLessThan((25 - 18) * 20);
    expect(setUp([...units], 'red').sprites()).toHaveLength(9);
    expect(setUp([units[1]], 'red').sprites()).toHaveLength(4);
  });

  it('skips units that are off the screen', () => {
    const { sprites } = setUp([
      { ...rifle, x: 22, y: 21 },
      { ...rifle, x: 40, y: 21 },
      { ...rifle, x: 22, y: 5 },
      { ...rifle, x: 2, y: 50 },
    ]);
    expect(sprites()).toHaveLength(4);
  });

  it('draws a unit whose centre is off the screen but whose sprite or shadow shows', () => {
    // Its right edge is x = 28, and a squad reaches nearly a tile.
    const justOut = setUp([{ ...rifle, x: 28.8, y: 24 }]).sprites();
    expect(justOut.length).toBeGreaterThan(0);
    const above = setUp([{ ...rifle, x: 24, y: 20.2 }]).sprites();
    expect(above.length).toBeGreaterThan(0);
    // A big unit reaches farther than a small one.
    const camp = { type: 'mobileCamp', faction: 'blue', x: 29.2, y: 24 } as const;
    expect(setUp([camp]).sprites().length).toBeGreaterThan(0);
    expect(setUp([{ ...rifle, x: 29.2, y: 24 }]).sprites()).toHaveLength(0);
    expect(setUp([{ ...camp, x: 30.5 }]).sprites()).toHaveLength(0);
  });

  it('draws a unit whose mark shows when the unit is below the screen', () => {
    const red = { type: 'mainTank', faction: 'red', x: 24, y: 27.9 } as const;
    expect(setUp([red]).sprites().length).toBeGreaterThan(0);
  });

  it('shows fewer soldiers as the squad takes damage, by redrawing the sprite', () => {
    const drawn: number[] = [];
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (_context, key) => {
        if (key.layer === 'body') drawn.push(key.soldiers);
      },
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    const mission = noUnits();
    const unit = createUnit(mission, 'rifleInfantry', 'blue', 22, 21);
    const frame = {
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      shots: [],
      explosions: [],
    };
    renderer.render(frame);
    renderer.render(frame);
    unit.health = 1;
    renderer.render(frame);
    expect(drawn).toEqual([4, 1]);
  });
});

describe('CanvasRenderer selection', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  it('marks the selected units with a ring under them and a health bar over them (AC-CTL-001.7)', () => {
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, art);
    renderer.resize(160, 120, 1);
    const mission = noUnits();
    const tank = createUnit(mission, 'mainTank', 'blue', 24, 24);
    createUnit(mission, 'mainTank', 'blue', 25, 24);
    const frame = {
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      shots: [],
      explosions: [],
    };
    renderer.render({ ...frame, selected: new Set<number>() });
    expect(screen.shapes).toEqual([]);
    expect(screen.rects).toHaveLength(1);

    screen.order.length = 0;
    renderer.render({ ...frame, selected: new Set([tank.id]) });
    expect(screen.shapes).not.toEqual([]);
    // The terrain's background, and the health bar's two parts.
    expect(screen.rects).toHaveLength(1 + 1 + 2);
    // The ring's two lines, then the images of the units, then the bar.
    const ring = screen.order.indexOf('shape');
    const units = screen.order.slice(ring + 2, -2);
    expect(screen.order.slice(ring, ring + 2)).toEqual(['shape', 'shape']);
    expect(units.length).toBeGreaterThan(0);
    expect(new Set(units)).toEqual(new Set(['image']));
    expect(screen.order.slice(-2)).toEqual(['rect', 'rect']);
  });
});
