import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import { startingRanges, type WeaponRanges } from '../../game/combat/weapons';
import { type Building, placeBuilding } from '../../game/buildings/building';
import { secondsToTicks, TICK_RATE } from '../../game/clock';
import { type Harvest, orderGather } from '../../game/economy/harvesting';
import { objectTiles, tileIndex, TileKind } from '../../game/map/map-data';
import { createMission, type MissionState, tick } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import type { Faction } from '../../game/faction';
import { createUnit, type Living, startTravel, type Unit } from '../../game/units/unit';
import { type BuildingType, UNIT_TYPES, VALUES, type UnitType } from '../../game/values';
import { BuildingMotion } from './building-motion';
import {
  BUILDING_STEPS,
  type BuildingKey,
  FUEL_DIMMING,
  GUN_SHADOW_OFFSET,
  idleGunAngle,
  RIG_DRILL_Y,
} from './building-sprites';
import { CanvasRenderer } from './canvas-renderer';
import { COVERED_ALPHA, DIMMED_ALPHA } from './fog';
import { GroundMarks } from './ground-marks';
import { lightsOf } from './jungle-art';
import { GLOW_SECONDS } from './jungle-glow';
import { DUSK_TINT, FLARE_TINT, GREAT_FLARE_TINT } from './lighting';
import {
  BUILDING_INK,
  FLARE_INK,
  INTERFACE_INK,
  PALETTE,
  RANGE_INK,
  REPAIR_INK,
  SHADOW_OPACITY,
} from './palette';
import { Recoil } from './recoil';
import { ShieldHits } from './shield-marks';
import { TurretAim } from './turret-aim';
import type { Shot } from './shots';
import type { FrameInput } from './renderer';
import { look, rememberBuildings, uncover } from '../../game/vision';
import type { SpriteKey } from './sprite-cache';
import type { TargetMarkKind } from './target-marks';
import { UnitMotion } from './unit-motion';
import {
  ART_SCALE,
  gearFrame,
  MARK_HEIGHT,
  mutationBits,
  SHADE_OFFSET,
  SHADOW_OFFSET,
  TOP_OFFSET,
  WALK_FRAMES,
  TREAD_FRAMES,
  RISE_STEPS,
  risingLegs,
  UNIT_MARGIN,
} from './unit-sprites';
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

  it('tints the map during a flare only, over the terrain (AC-ECO-005.3)', () => {
    const { rects, rectInks, renderer } = setUp();
    renderer.resize(160, 120, 1);
    const state = noUnits();
    const frame = () => {
      rects.length = 0;
      rectInks.length = 0;
      renderer.render({
        camera,
        state,
        alpha: 0,
        marks: [],
        box: undefined,
        selected: new Set<number>(),
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
      });
      return rectInks.filter((ink) => ink === tint).length;
    };
    let tint: string = FLARE_TINT;
    expect(frame()).toBe(0);
    state.tick = secondsToTicks(VALUES.flares.first + 10);
    expect(frame()).toBe(1);
    if (state.flare) state.flare.strength = 'great';
    expect(frame()).toBe(0);
    tint = GREAT_FLARE_TINT;
    expect(frame()).toBe(1);
    state.tick = secondsToTicks(VALUES.flares.first + VALUES.flares.length);
    expect(frame()).toBe(0);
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    });
    expect(images).toMatchObject([{ x: -240, y: -300, width: 960, height: 960 }]);
  });
});

/** Adds a finished building on the first free ground from the far end of the map, off screen. */
function addFarOff(mission: MissionState, type: BuildingType, faction: Faction = 'blue'): void {
  for (let y = mission.map.height - 5; y > 30; y -= 4) {
    for (let x = mission.map.width - 5; x > 30; x -= 4) {
      try {
        placeBuilding(mission, type, faction, x, y, { finished: true });
        return;
      } catch {
        // Not free here. Try the next place.
      }
    }
  }
  throw new Error('no room');
}

/** Everything is in sight, so that there is no fog unless a test wants it. */
function noUnits({ covered = false } = {}): MissionState {
  const mission = createMission({ scenario: { ...TEST_MISSION, uncovered: !covered }, seed: 1 });
  mission.units = [];
  return mission;
}

describe('CanvasRenderer marks', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function draw(
    frame: Pick<FrameInput, 'marks' | 'box' | 'selected'> &
      Partial<Pick<FrameInput, 'footprint' | 'rally'>>,
    pixelRatio = 1,
  ) {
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
    renderer.render({
      camera,
      state: noUnits(),
      alpha: 0,
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      ...frame,
    });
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

  it('draws the tiles and area of a building about to be placed, and nothing without one', () => {
    const overlay = {
      area: { x: 20, y: 20, width: 10, height: 10 },
      tiles: [{ x: 24, y: 24, allowed: false }],
    };
    const base = { marks: [], box: undefined, selected: new Set<number>() };
    const plain = draw(base).rects.length;
    const { rects, rectInks } = draw({ ...base, footprint: overlay });
    // The area filled and outlined, and the tile.
    expect(rects).toHaveLength(plain + 3);
    expect(rects.at(-1)).toMatchObject({ x: 80, y: 60, width: 20, height: 20 });
    expect(rectInks.at(-1)).toBe(INTERFACE_INK.blocked);
  });

  it('draws the rally point of the selected building, and nothing without one', () => {
    const base = { marks: [], box: undefined, selected: new Set<number>() };
    const plain = draw(base).shapes.length;
    const { shapes } = draw({ ...base, rally: { x: 25, y: 23 } });
    expect(shapes.length).toBeGreaterThan(plain);
    expect(shapes.at(-1)?.transform).toEqual([1, 0, 0, 1, 100, 40]);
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    });
    expect(screen.shapes.length).toBeGreaterThan(0);
  });

  it('draws different shapes for moving, attacking and hijacking (AC-CTL-002.3)', () => {
    const steps = (kind: TargetMarkKind) =>
      draw({
        marks: [{ ...moveMark, kind }],
        box: undefined,
        selected: new Set<number>(),
      }).shapes.map((shape) => shape.steps);
    expect(steps('attack').length).toBeGreaterThan(0);
    expect(steps('move')).not.toEqual(steps('attack'));
    expect(steps('hijack').length).toBeGreaterThan(0);
    expect(steps('hijack')).not.toEqual(steps('move'));
    expect(steps('hijack')).not.toEqual(steps('attack'));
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
          motion: new UnitMotion(),
          recoil: new Recoil(),
          aim: new TurretAim(),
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
    const [shadow, gear, shade, body, top] = sprites();
    expect(body).toMatchObject({ x: 40, y: 80, angle: 0 });
    expect(body?.scale).toBeCloseTo(SCALE);
    expect(shadow?.opacity).toBe(SHADOW_OPACITY);
    expect(gear?.opacity).toBe(1);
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
    // The shadow, gear, shade, body and top of the hull, then the shadows of the gun and the
    // turret, the gun, and the shade, body and top of the turret.
    const [, , , hull, , , , , , turret] = sprites(0.5);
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
      const [shadow, gear, shade, body, top] = sprites();
      for (const sprite of [shadow, gear, shade, body, top])
        expect(sprite?.angle).toBeCloseTo(angle);
      expect((shadow?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(SHADOW_OFFSET.hull.x * 20);
      expect((shadow?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(SHADOW_OFFSET.hull.y * 20);
      expect(gear).toMatchObject({ x: shade?.x, y: shade?.y });
      expect((shade?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(SHADE_OFFSET.hull.x * 20);
      expect((shade?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(SHADE_OFFSET.hull.y * 20);
      expect((top?.x ?? 0) - (body?.x ?? 0)).toBeCloseTo(TOP_OFFSET.hull.x * 20);
      expect((top?.y ?? 0) - (body?.y ?? 0)).toBeCloseTo(TOP_OFFSET.hull.y * 20);
    }
  });

  it('scales offsets with the device pixel ratio', () => {
    const { sprites } = setUp([{ ...rifle, x: 22, y: 21 }], undefined, 2);
    const [shadow, , , body] = sprites();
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
    // The shadow, gear, shade, body and top of the hull, then the gun's and the turret's, which
    // turn together and have no gear.
    expect(turned.map(({ angle }) => Math.round(angle * 10) / 10)).toEqual([
      0.3, 0.3, 0.3, 0.3, 0.3, 2, 2, 2, 2, 2, 2,
    ]);
  });

  it('lets the shadows of a turret and its gun fall on its hull', () => {
    const { sprites } = setUp([{ type: 'mainTank', faction: 'blue', x: 22, y: 21 }]);
    const opacities = sprites().map(({ opacity }) => opacity);
    expect(opacities).toEqual([
      SHADOW_OPACITY,
      1,
      1,
      1,
      1,
      SHADOW_OPACITY,
      SHADOW_OPACITY,
      1,
      1,
      1,
      1,
    ]);
  });

  it('draws no shadow on the ground over another unit, and no unit over a mark', () => {
    const { sprites } = setUp([
      { type: 'rifleInfantry', faction: 'red', x: 25, y: 25 },
      { ...rifle, x: 25, y: 24 },
    ]);
    const drawn = sprites();
    const opacities = drawn.map(({ opacity }) => opacity);
    expect(opacities).toEqual([SHADOW_OPACITY, SHADOW_OPACITY, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    // The red squad's mark comes after the blue squad, which is drawn later than its own.
    const mark = drawn[10];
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
    // Two shadows, and a gear, a shade, a body and a top for each, then the one mark.
    expect(drawn).toHaveLength(11);
    const mark = drawn[10];
    expect(mark?.angle).toBe(0);
    expect(mark?.x).toBeCloseTo((25 - 20) * 20);
    expect(mark?.y).toBeLessThan((25 - 18) * 20);
    expect(setUp([...units], 'red').sprites()).toHaveLength(11);
    expect(setUp([units[1]], 'red').sprites()).toHaveLength(5);
  });

  it('skips units that are off the screen', () => {
    const { sprites } = setUp([
      { ...rifle, x: 22, y: 21 },
      { ...rifle, x: 40, y: 21 },
      { ...rifle, x: 22, y: 5 },
      { ...rifle, x: 2, y: 50 },
    ]);
    expect(sprites()).toHaveLength(5);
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
    renderer.render(frame);
    renderer.render(frame);
    unit.health = 1;
    renderer.render(frame);
    expect(drawn).toEqual([4, 1]);
    // Three quarters of what a squad has with tougher infantry, and more than that without.
    unit.health = 108;
    renderer.render({ ...frame, state: { ...mission, bonuses: ['tougherInfantry'] } });
    expect(drawn).toEqual([4, 1, 3]);
  });
});

describe('CanvasRenderer unit animations (AC-APP-005.4)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** Units that can be moved, and the gear sprites that a frame shows. */
  function setUp() {
    const mission = noUnits();
    const motion = new UnitMotion();
    const keys = new WeakMap<object, SpriteKey>();
    const made: SpriteKey[] = [];
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (context, key) => {
        keys.set(context.canvas, { ...key });
        made.push({ ...key });
      },
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    return {
      mission,
      made,
      /** One tick in which every unit goes this far to the right. */
      tick(dx: number) {
        for (const unit of mission.units) {
          unit.prevX = unit.x;
          unit.x += dx;
        }
        motion.record(mission.units);
      },
      gear(alpha = 1) {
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
          motion,
          recoil: new Recoil(),
          aim: new TurretAim(),
        });
        return screen.images
          .map(({ source }) => keys.get(source as object))
          .filter((key) => key?.part === 'gear');
      },
    };
  }

  it('turns the tracks of a vehicle by how far it has gone, and stops them with it', () => {
    const { mission, tick, gear } = setUp();
    createUnit(mission, 'mainTank', 'blue', 22, 24);
    expect(gear()[0]?.frame).toBe(0);
    tick(0.09);
    const moved = gear()[0]?.frame;
    expect(moved).toBe(gearFrame('mainTank', 0.09, true));
    expect(moved).not.toBe(0);
    // Between two ticks it has gone only a part of the way.
    expect(gear(0.5)[0]?.frame).toBe(gearFrame('mainTank', 0.045, true));
    expect(gear(0.5)[0]?.frame).not.toBe(moved);
    tick(0);
    for (const alpha of [0, 0.5, 1]) expect(gear(alpha)[0]?.frame).toBe(moved);
  });

  it('has a squad walk while it moves, and stand when it stops', () => {
    const { mission, tick, gear } = setUp();
    createUnit(mission, 'rifleInfantry', 'blue', 22, 24);
    const standing = gear()[0]?.frame;
    const seen = new Set<number | undefined>();
    for (let i = 0; i < 30; i++) {
      tick(0.05);
      seen.add(gear()[0]?.frame);
    }
    expect(seen.size).toBe(WALK_FRAMES);
    expect(seen).not.toContain(standing);
    tick(0);
    expect(gear()[0]?.frame).toBe(standing);
  });

  it('uses the same gear for both factions and every kind of infantry', () => {
    const { mission, made, tick, gear } = setUp();
    for (const faction of ['blue', 'red'] as const) {
      for (const soldiers of [1, 2, 3, 4]) {
        for (const type of UNIT_TYPES) {
          const unit = createUnit(mission, type, faction, 21, 24);
          unit.health = (VALUES.units[type].health * soldiers) / 4;
        }
      }
    }
    for (let i = 0; i < 400; i++) {
      gear();
      tick(0.01);
    }
    tick(0);
    gear();
    const sprites = made.filter(({ part }) => part === 'gear');
    // Eight kinds of vehicle, squads of 1 to 4 soldiers, two beasts and a mech, that walk or stand.
    expect(sprites).toHaveLength(8 * TREAD_FRAMES + (4 + 2 + 1) * (WALK_FRAMES + 1));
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
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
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

describe('CanvasRenderer buildings', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  /** With a stub that reaches half a tile, sprites are 23 pixels wide at this zoom. */
  const SCALE = 20 / 23;

  interface Placed {
    type: BuildingType;
    faction?: Faction;
    x: number;
    y: number;
    /** The share built, from 0 up to but not including 1. Leave out for a finished building. */
    built?: number | undefined;
  }

  function setUp(placed: Placed[], playerFaction: Faction = 'blue', selected: number[] = []) {
    const mission = noUnits();
    const aim = new TurretAim();
    const buildings = placed.map(({ type, faction = 'blue', x, y, built }) => {
      const building = placeBuilding(mission, type, faction, x, y, {
        finished: built === undefined,
      });
      if (built !== undefined) {
        building.builtTicks = Math.round(built * secondsToTicks(VALUES.buildings[type].buildTime));
      }
      return building;
    });
    /** The key each sprite was drawn for, found from its canvas. */
    const keys = new WeakMap<object, BuildingKey>();
    let drawn = 0;
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      { draw: () => undefined, reach: () => 0.5 },
      playerFaction,
      {
        draw: (context, key) => {
          drawn++;
          keys.set(context.canvas, { ...key });
        },
        reach: () => 0.5,
      },
    );
    renderer.resize(camera.viewport.width, camera.viewport.height, 1);
    return {
      mission,
      buildings,
      aim,
      /** The number of sprites drawn so far, not drawn again from the cache. */
      get made() {
        return drawn;
      },
      /** The sprites in a frame, in order, with the key of each. */
      sprites(alpha = 0) {
        // As at the end of every tick.
        rememberBuildings(mission);
        screen.images.length = 0;
        renderer.render({
          camera,
          state: mission,
          alpha,
          marks: [],
          shots: [],
          explosions: [],
          motion: new UnitMotion(),
          recoil: new Recoil(),
          aim,
          box: undefined,
          selected: new Set(selected),
        });
        return screen.images
          .filter((image) => (image.source as HTMLCanvasElement).width < 100)
          .map(({ source, transform: [a = 0, b = 0, , , e = 0, f = 0], alpha: opacity }) => ({
            key: keys.get(source as object),
            angle: Math.atan2(b, a),
            scale: Math.hypot(a, b),
            x: e,
            y: f,
            opacity,
          }));
      },
    };
  }

  const barracks = { type: 'barracks', x: 26, y: 24 } as const;

  /** The fuel look of the building of a type, as drawn. */
  function bodyLook(drawn: { key?: BuildingKey | undefined }[], type: BuildingType) {
    return drawn.find(({ key }) => key?.part === 'body' && key.type === type)?.key?.look;
  }

  it('draws a building at the middle of its footprint, with its shadow first', () => {
    const [shadow, body] = setUp([barracks]).sprites();
    expect(shadow?.key?.part).toBe('shadow');
    expect(shadow?.opacity).toBe(SHADOW_OPACITY);
    expect(body?.key).toMatchObject({ type: 'barracks', faction: 'blue', part: 'body' });
    expect(body?.opacity).toBe(1);
    // A 2 x 2 building at (26, 24) has its middle at (27, 25).
    expect(body).toMatchObject({ x: 140, y: 80, angle: 0 });
    expect(body?.scale).toBeCloseTo(SCALE);
    expect(shadow).toMatchObject({ x: 140, y: 80 });
  });

  it('draws a wall with the sprite of the sides that join up with a wall (AC-BLD-006.1)', () => {
    const drawn = setUp([
      { type: 'wall', x: 24, y: 24 },
      { type: 'wall', x: 25, y: 24, built: 0.5 },
      { type: 'wall', x: 25, y: 25 },
      { type: 'wall', x: 26, y: 24, faction: 'red' },
      { type: 'wall', x: 24, y: 20 },
      // Not on the screen, but the wall beside it is.
      { type: 'wall', x: 24, y: 19 },
      { type: 'gunTurret', x: 25, y: 23 },
    ]).sprites();
    const joins = (part: string) =>
      drawn
        .filter(({ key }) => key?.part === part && key.type === 'wall')
        .map(({ key }) => key?.joins);
    // In the order placed, the wall of the enemy last, because it comes from what is remembered,
    // and without the wall that is off the screen.
    expect(joins('body')).toEqual([2, 8 | 4, 1, 1, 0]);
    expect(joins('shadow')).toEqual([2, 8 | 4, 1, 1, 0]);
    expect(drawn.find(({ key }) => key?.type === 'gunTurret')?.key?.joins).toBe(0);
  });

  it('draws every shadow before any building, so that no shadow lies over a roof', () => {
    const drawn = setUp([barracks, { type: 'fuelPlant', x: 22, y: 22 }]).sprites();
    expect(drawn.map(({ key }) => key?.part)).toEqual(['shadow', 'shadow', 'body', 'body']);
  });

  it('draws buildings under units', () => {
    const { mission, sprites } = setUp([barracks]);
    createUnit(mission, 'rifleInfantry', 'blue', 26.5, 23.5);
    const drawn = sprites();
    const body = drawn.findIndex(({ key }) => key?.part === 'body');
    // Unit sprites have no building key.
    const unit = drawn.findIndex(({ key }) => key === undefined);
    expect(body).toBeGreaterThanOrEqual(0);
    expect(unit).toBeGreaterThan(body);
  });

  it('turns the gun of a turret on its own, and keeps it still from frame to frame', () => {
    const { sprites } = setUp([
      { type: 'gunTurret', x: 21, y: 22 },
      { type: 'gunTurret', x: 25, y: 25 },
    ]);
    const first = sprites();
    const guns = first.filter(({ key }) => key?.part === 'gun');
    const bodies = first.filter(({ key }) => key?.part === 'body');
    expect(guns).toHaveLength(2);
    for (const body of bodies) expect(body.angle).toBe(0);
    expect(guns[0]?.angle).not.toBeCloseTo(guns[1]?.angle ?? 0);
    expect(sprites().filter(({ key }) => key?.part === 'gun')).toEqual(guns);
    // The gun's shadow falls on the base, after the base.
    const parts = first.map(({ key }) => key?.part);
    expect(parts.indexOf('gunShadow')).toBeGreaterThan(parts.indexOf('body'));
    expect(parts.indexOf('gun')).toBeGreaterThan(parts.indexOf('gunShadow'));
    expect(first.find(({ key }) => key?.part === 'gunShadow')?.opacity).toBe(SHADOW_OPACITY);
  });

  describe('of a gun turret that fired (AC-APP-005.8)', () => {
    /** Fires a turret down, at a target under it, and turns its gun for some ticks. */
    function fireDown({ mission, aim }: ReturnType<typeof setUp>, turret: Building, ticks = 7) {
      const [fromX, fromY] = [turret.x + 0.5, turret.y + 0.5];
      mission.events = [
        {
          type: 'fired',
          weapon: 'gunTurret',
          faction: turret.faction,
          shooterId: turret.id,
          targetId: 0,
          fromX,
          fromY,
          toX: fromX,
          toY: fromY + 4,
        },
      ];
      for (let i = 0; i < ticks; i++) {
        aim.record(mission, 'blue');
        mission.events = [];
      }
    }

    const partOf = (scene: ReturnType<typeof setUp>, part: string, alpha?: number) =>
      scene.sprites(alpha).find(({ key }) => key?.part === part);

    for (const faction of ['blue', 'red'] as const) {
      it(`points the gun of a ${faction} one and its shadow where it aims`, () => {
        const scene = setUp([{ type: 'gunTurret', faction, x: 25, y: 25 }]);
        const [turret] = scene.buildings;
        if (!turret) throw new Error('no turret');
        const idle = partOf(scene, 'gun')?.angle;
        fireDown(scene, turret);
        const gun = partOf(scene, 'gun');
        const shadow = partOf(scene, 'gunShadow');
        expect(gun?.angle).not.toBeCloseTo(idle ?? 0);
        expect(gun?.angle).toBeCloseTo(Math.PI / 2);
        expect(shadow?.angle).toBeCloseTo(Math.PI / 2);
        // The light keeps its direction (D-9.3).
        expect((shadow?.x ?? 0) - (gun?.x ?? 0)).toBeCloseTo(GUN_SHADOW_OFFSET.x * camera.zoom);
        expect((shadow?.y ?? 0) - (gun?.y ?? 0)).toBeCloseTo(GUN_SHADOW_OFFSET.y * camera.zoom);
        // Its base stays as it is.
        expect(partOf(scene, 'body')?.angle).toBe(0);
      });
    }

    it('blends the turn between two ticks', () => {
      const scene = setUp([{ type: 'gunTurret', x: 25, y: 25 }]);
      const [turret] = scene.buildings;
      if (!turret) throw new Error('no turret');
      fireDown(scene, turret, 1);
      for (const part of ['gun', 'gunShadow']) {
        const [start, middle, end] = [0, 0.5, 1].map((alpha) => {
          const { angle = 0 } = partOf(scene, part, alpha) ?? {};
          return angle;
        });
        const wanted = [0, 0.5, 1].map((alpha) => scene.aim.angle(turret.id, alpha));
        [start, middle, end].forEach((angle, i) => {
          expect(Math.cos((angle ?? 0) - (wanted[i] ?? 0))).toBeCloseTo(1);
        });
        expect(start).not.toBeCloseTo(middle ?? 0);
        expect(middle).not.toBeCloseTo(end ?? 0);
      }
    });

    it('leaves the gun where it points when the turret goes dark (AC-ECO-004.4)', () => {
      const scene = setUp([
        { type: 'gunTurret', x: 25, y: 25 },
        { type: 'fuelPlant', x: 22, y: 22 },
      ]);
      const [turret] = scene.buildings;
      if (!turret) throw new Error('no turret');
      fireDown(scene, turret);
      expect(partOf(scene, 'gun')?.key?.look).toBe('full');
      scene.mission.buildings = [turret];
      for (let i = 0; i < 20; i++) scene.aim.record(scene.mission, 'blue');
      const gun = partOf(scene, 'gun');
      expect(gun?.key?.look).toBe('dark');
      expect(gun?.angle).toBeCloseTo(Math.PI / 2);
    });
  });

  it('draws the drill of a survey rig in it, which turns while it drills (AC-TUT-003.2)', () => {
    const { mission, buildings, sprites } = setUp([{ type: 'surveyRig', x: 26, y: 24 }]);
    const [rig] = buildings;
    if (!rig) throw new Error('no rig');
    const drill = () => {
      const drawn = sprites();
      expect(drawn.map(({ key }) => key?.part)).toEqual(['shadow', 'body', 'gun']);
      return drawn[2];
    };
    const still = drill();
    expect(still).toMatchObject({ x: 140, y: 80 });
    mission.tick += 7;
    expect(drill()?.angle).toBe(still?.angle);
    rig.drilling = true;
    const before = drill()?.angle;
    mission.tick += 7;
    expect(drill()?.angle).not.toBeCloseTo(before ?? 0);
  });

  it('draws the drill of a fuel rig at the foot of its derrick, once it is finished (REQ-BLD-010)', () => {
    const { buildings, sprites } = setUp([{ type: 'fuelRig', x: 26, y: 24 }]);
    const [rig] = buildings;
    if (!rig) throw new Error('no rig');
    const drawn = sprites();
    expect(drawn.map(({ key }) => key?.part)).toEqual(['shadow', 'body', 'gun']);
    expect(drawn[2]).toMatchObject({ x: 140, y: 80 + RIG_DRILL_Y * 20 });
    rig.finished = false;
    expect(sprites().map(({ key }) => key?.part)).toEqual(['shadow', 'body']);
  });

  it('shows a broken survey rig by its health, and never a lack of fuel', () => {
    const { buildings, sprites } = setUp([
      { type: 'surveyRig', x: 26, y: 24 },
      { type: 'barracks', x: 23, y: 22 },
    ]);
    const [rig] = buildings;
    if (!rig) throw new Error('no rig');
    expect(bodyLook(sprites(), 'barracks')).toBe('dark');
    expect(bodyLook(sprites(), 'surveyRig')).toBe('full');
    rig.health *= 0.3;
    expect(bodyLook(sprites(), 'surveyRig')).toBe('dark');
  });

  it('shows the damage of a head office, out of sight as it was last seen (AC-BLD-011.3)', () => {
    const { mission, buildings, sprites } = setUp([
      { type: 'headOffice', faction: 'green', x: 24, y: 22 },
    ]);
    const [office] = buildings;
    if (!office) throw new Error('no office');
    const whole = office.health;
    expect(bodyLook(sprites(), 'headOffice')).toBe('full');
    office.health = whole / 2;
    expect(bodyLook(sprites(), 'headOffice')).toBe('slowed');
    mission.vision.blue.watchers.fill(0);
    office.health = whole / 5;
    expect(bodyLook(sprites(), 'headOffice')).toBe('slowed');
    mission.vision.blue.watchers.fill(1);
    expect(bodyLook(sprites(), 'headOffice')).toBe('dark');
  });

  it('draws the ruin of a head office where it stood (AC-BLD-011.4)', () => {
    const { mission, sprites } = setUp([]);
    mission.ruins.push({ type: 'headOffice', faction: 'green', x: 22, y: 22 });
    const ruin = sprites().filter(({ key }) => key?.part === 'ruin');
    expect(ruin).toMatchObject([{ key: { type: 'headOffice', faction: 'green' }, x: 80, y: 60 }]);
  });

  it('drops the shadow of a gun the same way whichever way the gun points (D-9.3)', () => {
    const drawn = setUp([
      { type: 'gunTurret', x: 21, y: 22 },
      { type: 'gunTurret', x: 25, y: 25 },
    ]).sprites();
    const guns = drawn.filter(({ key }) => key?.part === 'gun');
    const shadows = drawn.filter(({ key }) => key?.part === 'gunShadow');
    expect(guns).toHaveLength(2);
    expect(guns[0]?.angle).not.toBeCloseTo(guns[1]?.angle ?? 0);
    guns.forEach((gun, i) => {
      expect(shadows[i]?.angle).toBeCloseTo(gun.angle);
      // Down and to the right, because the light comes from the upper left.
      expect(GUN_SHADOW_OFFSET.x).toBeGreaterThan(0);
      expect(GUN_SHADOW_OFFSET.y).toBeGreaterThan(0);
      expect((shadows[i]?.x ?? 0) - gun.x).toBeCloseTo(GUN_SHADOW_OFFSET.x * camera.zoom);
      expect((shadows[i]?.y ?? 0) - gun.y).toBeCloseTo(GUN_SHADOW_OFFSET.y * camera.zoom);
    });
  });

  it('draws a building by how far it has risen, and a finished one whole (AC-BLD-002.5)', () => {
    const steps = (built?: number) =>
      setUp([{ ...barracks, built }])
        .sprites()
        .map(({ key }) => key?.step);
    expect(steps()).toEqual([BUILDING_STEPS, BUILDING_STEPS]);
    expect(steps(0)).toEqual([0, 0]);
    expect(steps(0.5)).toEqual([5, 5]);
    expect(steps(0.99)).toEqual([BUILDING_STEPS - 1, BUILDING_STEPS - 1]);
  });

  it('draws no gun on a turret that is rising, and no sprite again within a step', () => {
    const scene = setUp([{ type: 'gunTurret', x: 25, y: 25, built: 0.52 }]);
    expect(scene.sprites().map(({ key }) => key?.part)).toEqual(['shadow', 'body']);
    const before = scene.made;
    const [turret] = scene.buildings;
    if (turret) turret.builtTicks += 1;
    scene.sprites();
    expect(scene.made).toBe(before);
    if (turret) turret.builtTicks += secondsToTicks(VALUES.buildings.gunTurret.buildTime) / 5;
    scene.sprites();
    expect(scene.made).toBeGreaterThan(before);
  });

  it('shows the fuel the faction gets on its buildings that need it (AC-ECO-004.5)', () => {
    const looks = (placed: Placed[]) =>
      setUp(placed)
        .sprites()
        .filter(({ key }) => key?.part === 'body')
        .map(({ key }) => `${key?.type} ${key?.look}`);
    const plant = { type: 'fuelPlant', x: 22, y: 22 } as const;
    // Nothing makes fuel, so the barracks is stopped, and the plant doesn't care.
    expect(looks([barracks])).toEqual(['barracks dark']);
    // One plant makes 100 for a need of 20.
    expect(looks([barracks, plant])).toEqual(['barracks full', 'fuelPlant full']);
    // Four factories and the barracks need more than the 100 that one plant makes.
    const hungry = [
      { type: 'vehicleFactory', x: 2, y: 34 },
      { type: 'vehicleFactory', x: 6, y: 34 },
      { type: 'vehicleFactory', x: 10, y: 34 },
      { type: 'vehicleFactory', x: 14, y: 34 },
    ] as const;
    expect(looks([barracks, plant, ...hungry])).toEqual(['barracks slowed', 'fuelPlant full']);
  });

  it('slows the buildings of both factions during a flare (AC-ECO-005.3)', () => {
    const placed: Placed[] = [
      { type: 'fuelPlant', x: 22, y: 22 },
      { type: 'barracks', x: 24, y: 22 },
      { type: 'fuelPlant', faction: 'red', x: 18, y: 22 },
      { type: 'barracks', faction: 'red', x: 20, y: 22 },
      // Each side needs exactly what its plant makes, so half of it is short.
      { type: 'vehicleFactory', x: 2, y: 34 },
      { type: 'vehicleFactory', x: 6, y: 34 },
      { type: 'vehicleFactory', faction: 'red', x: 10, y: 34 },
      { type: 'vehicleFactory', faction: 'red', x: 14, y: 34 },
    ];
    const scene = setUp(placed);
    const looks = () =>
      scene
        .sprites()
        .filter(({ key }) => key?.part === 'body' && key.type === 'barracks')
        .map(({ key }) => `${key?.faction} ${key?.look}`);
    expect(looks()).toEqual(['blue full', 'red full']);
    scene.mission.tick = secondsToTicks(VALUES.flares.first);
    expect(looks()).toEqual(['blue slowed', 'red slowed']);
    scene.mission.tick = secondsToTicks(VALUES.flares.first + VALUES.flares.length);
    expect(looks()).toEqual(['blue full', 'red full']);
  });

  it('counts the fuel of a faction on its own buildings, and not that of the other', () => {
    const { sprites } = setUp([
      barracks,
      { type: 'fuelPlant', faction: 'red', x: 22, y: 22 },
      { type: 'barracks', faction: 'red', x: 24, y: 22 },
    ]);
    const looks = sprites()
      .filter(({ key }) => key?.part === 'body')
      .map(({ key }) => `${key?.faction} ${key?.type} ${key?.look}`);
    expect(looks).toEqual(['blue barracks dark', 'red fuelPlant full', 'red barracks full']);
  });

  it('shows no lack of fuel on a building that is rising, which needs none', () => {
    const { sprites } = setUp([
      { ...barracks, built: 0.5 },
      { type: 'waterPump', x: 22, y: 22 },
    ]);
    const drawn = sprites();
    expect(bodyLook(drawn, 'waterPump')).toBe('dark');
    expect(bodyLook(drawn, 'barracks')).toBe('full');
  });

  it('does not count a fuel plant that is still rising', () => {
    const { sprites } = setUp([barracks, { type: 'fuelPlant', x: 22, y: 22, built: 0.9 }]);
    expect(bodyLook(sprites(), 'barracks')).toBe('dark');
  });

  it('counts the fuel of buildings that are off the screen', () => {
    const { sprites } = setUp([barracks, { type: 'fuelPlant', x: 3, y: 29 }]);
    expect(bodyLook(sprites(), 'barracks')).toBe('full');
  });

  it('marks the buildings of enemies with a mark that stays upright (AC-APP-005.3)', () => {
    const enemy = { ...barracks, faction: 'red' } as const;
    const drawn = setUp([enemy]).sprites();
    const mark = drawn.at(-1);
    expect(mark?.key).toMatchObject({ part: 'mark', faction: 'red' });
    expect(mark?.angle).toBe(0);
    expect(mark?.x).toBeCloseTo(140);
    // Above the top edge of the footprint, which is at y = 60.
    expect(mark?.y).toBeLessThan(60);
    expect(drawn.filter(({ key }) => key?.part === 'mark')).toHaveLength(1);
    expect(
      setUp([barracks])
        .sprites()
        .filter(({ key }) => key?.part === 'mark'),
    ).toHaveLength(0);
    expect(
      setUp([enemy], 'red')
        .sprites()
        .filter(({ key }) => key?.part === 'mark'),
    ).toHaveLength(0);
  });

  it('skips buildings that are off the screen, and draws those that reach in', () => {
    const count = (placed: Placed) => setUp([placed]).sprites().length;
    expect(count({ type: 'barracks', x: 36, y: 24 })).toBe(0);
    expect(count({ type: 'barracks', x: 18, y: 35 })).toBe(0);
    // A building whose footprint is just off the screen shows if its shadow or mark reaches in.
    expect(count({ type: 'vehicleFactory', x: 15, y: 22 })).toBe(0);
    expect(count({ type: 'vehicleFactory', x: 17, y: 22 })).toBeGreaterThan(0);
    expect(count({ type: 'vehicleFactory', x: 28, y: 22 })).toBeGreaterThan(0);
  });

  it('marks a selected building with a ring and a health bar (AC-CTL-001.7)', () => {
    const screen = fakeCanvas();
    const mission = noUnits();
    const building = placeBuilding(mission, 'barracks', 'blue', 26, 24, { finished: true });
    // So that it has fuel, and no sign for the lack of it.
    addFarOff(mission, 'fuelPlant');
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    const frame = {
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
    };
    renderer.render({ ...frame, selected: new Set<number>() });
    expect(screen.shapes).toEqual([]);
    expect(screen.rects).toHaveLength(1);

    screen.order.length = 0;
    renderer.render({ ...frame, selected: new Set([building.id]) });
    expect(screen.shapes).toHaveLength(2);
    // The building's sprites, then its ring round them, then the bar.
    expect(screen.rects).toHaveLength(1 + 1 + 2);
    const ring = screen.order.indexOf('shape');
    expect(screen.order.slice(ring, ring + 2)).toEqual(['shape', 'shape']);
    expect(screen.order.slice(-2)).toEqual(['rect', 'rect']);
    expect(screen.order.slice(0, ring)).toContain('image');
  });
});

describe('CanvasRenderer firing (AC-APP-005.5)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  const ANGLE = 1;

  /** A tank that can fire, and where the sprites of a frame are, by part and layer. */
  function setUp(pixelRatio = 1) {
    const mission = noUnits();
    const tank = createUnit(mission, 'mainTank', 'blue', 24, 24);
    tank.turretAngle = tank.prevTurretAngle = ANGLE;
    const recoil = new Recoil();
    const keys = new WeakMap<object, string>();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (context, { part, layer }) => keys.set(context.canvas, `${part} ${layer}`),
      reach: () => 0.5,
    });
    renderer.resize(160, 120, pixelRatio);
    return {
      recoil,
      fire() {
        recoil.record([firedBy(tank)]);
        recoil.update(0);
      },
      places() {
        screen.images.length = 0;
        renderer.render({
          camera,
          state: mission,
          alpha: 0,
          marks: [],
          box: undefined,
          selected: new Set<number>(),
          shots: [],
          explosions: [],
          motion: new UnitMotion(),
          recoil,
          aim: new TurretAim(),
        });
        return new Map(
          screen.images.map(({ source, transform: [, , , , x = 0, y = 0] }) => [
            keys.get(source as object),
            { x, y },
          ]),
        );
      },
    };
  }

  /** How far the gun is back along its angle, in CSS pixels, and how far it is off to a side. */
  function moved(now?: { x: number; y: number }, rest?: { x: number; y: number }) {
    // Not a number for a sprite that wasn't drawn, which fails the test.
    const [dx, dy] = [(rest?.x ?? NaN) - (now?.x ?? NaN), (rest?.y ?? NaN) - (now?.y ?? NaN)];
    return {
      back: dx * Math.cos(ANGLE) + dy * Math.sin(ANGLE),
      aside: dy * Math.cos(ANGLE) - dx * Math.sin(ANGLE),
    };
  }

  it('jumps the gun of a tank back along its angle, with its shadow', () => {
    const { places, fire } = setUp();
    const rest = places();
    fire();
    const now = places();
    for (const sprite of ['gun body', 'gun shadow']) {
      const { back, aside } = moved(now.get(sprite), rest.get(sprite));
      // 3 art units of a twentieth of a tile, at 20 pixels per tile.
      expect(back).toBeCloseTo(3);
      expect(aside).toBeCloseTo(0);
    }
  });

  it('leaves the turret and the hull where they are', () => {
    const { places, fire } = setUp();
    const rest = places();
    fire();
    const now = places();
    for (const sprite of ['turret body', 'turret shadow', 'hull body', 'hull shadow']) {
      expect(now.get(sprite)).toEqual(rest.get(sprite));
    }
  });

  it('brings the gun back within half a second', () => {
    const { places, fire, recoil } = setUp();
    const rest = places();
    fire();
    recoil.update(100);
    const later = moved(places().get('gun body'), rest.get('gun body'));
    expect(later.back).toBeGreaterThan(0);
    expect(later.back).toBeLessThan(2);
    recoil.update(400);
    expect(places().get('gun body')).toEqual(rest.get('gun body'));
  });

  it('moves the gun by the same way on a sharp screen', () => {
    const { places, fire } = setUp(2);
    const rest = places();
    fire();
    expect(moved(places().get('gun body'), rest.get('gun body')).back).toBeCloseTo(6);
  });
});

describe('CanvasRenderer animal attacks (AC-APP-005.7)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  /** When each animal is farthest forward, and how far in art units (D-9.21). */
  const FARTHEST = { nipper: { ms: 80, far: 3 }, slab: { ms: 150, far: 5 } } as const;

  /** One unit, and the sprites of a frame that shows it. */
  function setUp(type: UnitType, faction: Unit['faction'] = 'wildlife', angle = 1) {
    const mission = noUnits();
    const unit = createUnit(mission, type, faction, 24, 24);
    unit.hullAngle = unit.prevHullAngle = angle;
    if (unit.grazing) unit.grazing.mood = 'provoked';
    const recoil = new Recoil();
    const keys = new WeakMap<object, SpriteKey>();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (context, key) => keys.set(context.canvas, { ...key }),
      reach: () => 0.5,
    });
    return {
      mission,
      unit,
      recoil,
      attack() {
        recoil.record([firedBy(unit)]);
        recoil.update(0);
      },
      sprites(zoom = camera.zoom, pixelRatio = 1) {
        renderer.resize(160, 120, pixelRatio);
        screen.images.length = 0;
        renderer.render({
          camera: { ...camera, zoom },
          state: mission,
          alpha: 0,
          marks: [],
          box: undefined,
          selected: new Set<number>(),
          shots: [],
          explosions: [],
          motion: new UnitMotion(),
          recoil,
          aim: new TurretAim(),
        });
        return screen.images.flatMap(({ source, transform }) => {
          const key = keys.get(source as object);
          return key ? [{ ...key, transform }] : [];
        });
      },
    };
  }

  type Sprites = ReturnType<ReturnType<typeof setUp>['sprites']>;

  /** Checks that the hull is this many device pixels farther along its angle, and no more. */
  function expectForward(rest: Sprites, now: Sprites, angle: number, forward: number) {
    // The same images in the same order, each turned and sized as before.
    expect(now.map(({ transform, ...key }) => [key, transform.slice(0, 4)])).toEqual(
      rest.map(({ transform, ...key }) => [key, transform.slice(0, 4)]),
    );
    expect(rest.filter(({ part }) => part === 'hull').map(({ layer }) => layer)).toEqual([
      'shadow',
      'shade',
      'body',
      'top',
    ]);
    now.forEach(({ part, layer, transform }, i) => {
      const [, , , , x = NaN, y = NaN] = transform;
      const [, , , , restX = NaN, restY = NaN] = rest[i]?.transform ?? [];
      const by = part === 'hull' ? forward : 0;
      expect(x - restX, `${part} ${layer}`).toBeCloseTo(Math.cos(angle) * by);
      expect(y - restY, `${part} ${layer}`).toBeCloseTo(Math.sin(angle) * by);
    });
  }

  describe.each(['nipper', 'slab'] as const)('a %s', (type) => {
    const { ms, far } = FARTHEST[type];

    it.each([
      { angle: 0, zoom: 20, pixelRatio: 1 },
      { angle: 1, zoom: 44, pixelRatio: 1 },
      { angle: 2.5, zoom: 24, pixelRatio: 2 },
      { angle: -2, zoom: 33, pixelRatio: 3 },
    ])(
      'moves its hull forward, not its legs or its mark: angle $angle, zoom $zoom at $pixelRatio',
      ({ angle, zoom, pixelRatio }) => {
        const { sprites, attack, recoil } = setUp(type, 'wildlife', angle);
        const rest = sprites(zoom, pixelRatio);
        expect(rest.map(({ part }) => part)).toContain('gear');
        expect(rest.map(({ part }) => part)).toContain('mark');
        attack();
        recoil.update(ms);
        const forward = far * ART_SCALE[type] * zoom * pixelRatio;
        expectForward(rest, sprites(zoom, pixelRatio), angle, forward);
        recoil.update(500);
        expectForward(rest, sprites(zoom, pixelRatio), angle, 0);
      },
    );

    it('stays where it is until it attacks', () => {
      const { sprites, recoil, mission } = setUp(type);
      const rest = sprites();
      // Another one attacks.
      const other = createUnit(mission, type, 'wildlife', 60, 60);
      recoil.record([firedBy(other)]);
      recoil.update(0);
      recoil.update(ms);
      expectForward(rest, sprites(), 1, 0);
    });
  });

  it('draws a slab above the screen whose shadow reaches onto it as it attacks', () => {
    // The top edge is y = 21, and it faces down. Its shadow reaches 1.4 tiles from its centre,
    // which is 0.22 lower because it stands, and 0.21 forward as it attacks.
    const { unit, sprites } = setUp('slab', 'wildlife', Math.PI / 2);
    unit.y = unit.prevY = 21 - 1.8;
    expect(sprites().length).toBeGreaterThan(0);
  });

  it('leaves a squad that fires where it is', () => {
    const { sprites, attack, recoil } = setUp('rifleInfantry', 'blue');
    const rest = sprites();
    attack();
    recoil.update(80);
    expect(sprites()).toEqual(rest);
  });

  it('leaves a calm slab where it is, as a boulder', () => {
    const { unit, sprites, attack, recoil } = setUp('slab');
    Object.assign(unit.grazing ?? {}, { mood: 'calm' });
    const rest = sprites();
    attack();
    recoil.update(150);
    expect(sprites()).toEqual(rest);
  });

  it('has a slab that is still standing up attack without a jump', () => {
    const { mission, unit, sprites, attack, recoil } = setUp('slab');
    mission.tick = 105;
    Object.assign(unit.grazing ?? {}, { changedTick: 100 });
    const rest = sprites();
    const hull = rest.find(({ part }) => part === 'hull')?.frame ?? NaN;
    expect(hull).toBeGreaterThan(0);
    expect(hull).toBeLessThan(RISE_STEPS);
    attack();
    expect(sprites()).toEqual(rest);
    recoil.update(150);
    expectForward(rest, sprites(), 1, FARTHEST.slab.far * ART_SCALE.slab * camera.zoom);
  });
});

/** The event of a unit that fires to the right. */
function firedBy({ id, type, faction, x, y }: Unit): Shot['event'] {
  return {
    type: 'fired',
    weapon: type as Shot['event']['weapon'],
    faction,
    shooterId: id,
    targetId: 0,
    fromX: x,
    fromY: y,
    toX: x + 4,
    toY: y,
  };
}

describe("CanvasRenderer with red's broadcast tower selected (AC-BLD-007.2)", () => {
  function setUp() {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const tower = placeBuilding(mission, 'broadcastTower', 'red', 24, 24, { finished: true });
    const plant = placeBuilding(mission, 'fuelPlant', 'red', 50, 40, { finished: true });
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const inks: unknown[] = [];
    const stroke = context.stroke.bind(context);
    context.stroke = () => {
      stroke();
      inks.push(context.strokeStyle);
    };
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    /** What shows of the selection in a frame, after everyone has looked. */
    const shown = (fogHidden = false) => {
      look(mission);
      rememberBuildings(mission);
      inks.length = 0;
      screen.rects.length = 0;
      renderer.render({
        camera: { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } },
        state: mission,
        alpha: 0,
        marks: [],
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        box: undefined,
        selected: new Set([tower.id]),
        fogHidden,
      });
      return {
        ring: inks.includes(INTERFACE_INK.select),
        reach: inks.includes(INTERFACE_INK.towerReach),
        // All but the background.
        health: screen.rects.length > 1,
      };
    };
    return { mission, tower, plant, scout, shown };
  }

  it('shows its ring, its health and how far it helps red', () => {
    expect(setUp().shown()).toEqual({ ring: true, reach: true, health: true });
  });

  it('goes by what the player saw last once it is out of sight, and hides its health', () => {
    const { mission, scout, shown } = setUp();
    shown();
    scout.x = 5.5;
    expect(shown()).toEqual({ ring: true, reach: true, health: false });
    // Neither that it has no fuel any more, nor that it is gone, shows from afar.
    mission.buildings = [];
    expect(shown()).toEqual({ ring: true, reach: true, health: false });
    scout.x = 21.5;
    expect(shown()).toEqual({ ring: false, reach: false, health: false });
  });

  it('shows no reach without fuel', () => {
    const { mission, tower, shown } = setUp();
    mission.buildings = [tower];
    expect(shown()).toEqual({ ring: true, reach: false, health: true });
  });

  it("shows no reach once it is the player's", () => {
    const { tower, plant, shown } = setUp();
    tower.faction = plant.faction = 'blue';
    expect(shown()).toEqual({ ring: true, reach: false, health: true });
  });

  it('shows all of it with the fog hidden', () => {
    const { scout, shown } = setUp();
    scout.x = 5.5;
    expect(shown(true)).toEqual({ ring: true, reach: true, health: true });
  });
});

describe('CanvasRenderer fog (REQ-MAP-003)', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp() {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const keys = new WeakMap<object, string>();
    const frames = new WeakMap<object, number>();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      {
        draw: (context, { faction, part, layer, frame }) => {
          keys.set(context.canvas, `${faction} ${part} ${layer}`);
          frames.set(context.canvas, frame);
        },
        reach: () => 0.5,
      },
      'blue',
      {
        draw: (context, { faction, step, part }) =>
          keys.set(context.canvas, `${faction} building ${part} ${step}`),
        reach: () => 0.5,
      },
    );
    renderer.resize(160, 120, 1);
    const drawn = (shots: FrameInput['shots'] = []) => {
      screen.images.length = 0;
      screen.order.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        shots,
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        box: undefined,
        selected: new Set<number>(),
      });
      return screen.images.map(({ source }) => {
        const { width, height } = source as HTMLCanvasElement;
        const isMask = width === mission.map.width && height === mission.map.height;
        return isMask ? 'fog' : (keys.get(source as object) ?? 'terrain');
      });
    };
    const frameOf = (image: number) => frames.get(screen.images[image]?.source as object);
    return { mission, screen, drawn, frameOf };
  }

  it('hides enemy units that are out of sight, with their marks (AC-MAP-003.2)', () => {
    const { mission, drawn } = setUp();
    createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    look(mission);
    expect(drawn()).not.toContainEqual(expect.stringContaining('red'));
    createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    expect(drawn()).toContain('red hull body');
    expect(drawn()).toContain('red mark body');
  });

  it('draws those that are only there to be seen, where the ground is in sight (AC-TUT-003.6)', () => {
    const { mission, drawn } = setUp();
    createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    mission.bystanders.push(...mission.units.splice(0));
    look(mission);
    expect(drawn()).not.toContainEqual(expect.stringContaining('red'));
    uncover(mission, 'blue', { x: 24, y: 24, width: 1, height: 1 });
    expect(drawn()).toContain('red hull body');
    expect(drawn()).toContain('red mark body');
  });

  it('marks a slab only once it is provoked, and hides one that was seen (AC-WLD-003.2, 003.3)', () => {
    const { mission, drawn } = setUp();
    const slab = createUnit(mission, 'slab', 'wildlife', 24.5, 24.5);
    const tank = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    expect(drawn()).toContain('wildlife hull body');
    expect(drawn()).not.toContain('wildlife mark body');
    // Seen once, and now in the fog.
    tank.x = 40;
    look(mission);
    expect(drawn()).not.toContainEqual(expect.stringContaining('wildlife'));
    tank.x = 21.5;
    look(mission);
    for (const mood of ['provoked', 'returning'] as const) {
      Object.assign(slab.grazing ?? {}, { mood });
      expect(drawn(), mood).toContain('wildlife mark body');
    }
  });

  it('draws a slab with as much of its legs, its hull and its shadow as it has stood up (AC-WLD-003.3)', () => {
    const { mission, screen, drawn, frameOf } = setUp();
    const slab = createUnit(mission, 'slab', 'wildlife', 24.5, 24.5);
    createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    /** The frames of its hull and its legs, and how far its shadow is from it. */
    const looks = () => {
      const keys = drawn();
      const at = (key: string) => screen.images[keys.indexOf(key)]?.transform[4] ?? NaN;
      return {
        hull: frameOf(keys.indexOf('wildlife hull body')),
        // The first is that of whoever was made first, which is the slab.
        legs: frameOf(keys.indexOf('blue gear shade')),
        shadow: at('wildlife hull shadow') - at('wildlife hull body'),
      };
    };
    const calm = looks();
    expect(calm).toMatchObject({ hull: 0, legs: risingLegs(0) });
    mission.tick = 105;
    Object.assign(slab.grazing ?? {}, { mood: 'provoked', changedTick: 100 });
    const rising = looks();
    expect(rising.hull).toBeGreaterThan(0);
    expect(rising.hull).toBeLessThan(RISE_STEPS);
    expect(rising.legs).toBe(risingLegs(rising.hull ?? NaN));
    mission.tick = 200;
    const standing = looks();
    // On its feet it has the legs of an animal that stands, and later those of its steps.
    expect(standing).toMatchObject({ hull: RISE_STEPS, legs: 0 });
    expect(rising.shadow).toBeGreaterThan(calm.shadow);
    expect(standing.shadow).toBeCloseTo(2 * calm.shadow);
  });

  it('draws an arc bot as charged until its burst is over, and again later (AC-UNT-009.1)', () => {
    const { mission, drawn, frameOf } = setUp();
    const bot = createUnit(mission, 'arcBot', 'blue', 21.5, 24.5);
    look(mission);
    const hull = () => frameOf(drawn().indexOf('blue hull top'));
    const charged = hull();
    mission.tick = 100;
    Object.assign(bot, { nextShotTick: 108, burstShotsLeft: 2 });
    expect(hull()).toBe(charged);
    Object.assign(bot, { nextShotTick: 220, burstShotsLeft: 0 });
    expect(hull()).not.toBe(charged);
    mission.tick = 220;
    expect(hull()).toBe(charged);
  });

  it('draws an enemy building as it last looked, and not before it was seen (AC-MAP-003.3)', () => {
    const { mission, drawn } = setUp();
    const barracks = placeBuilding(mission, 'barracks', 'red', 24, 24, { finished: false });
    look(mission);
    rememberBuildings(mission);
    expect(drawn()).not.toContainEqual(expect.stringContaining('building'));

    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    rememberBuildings(mission);
    expect(drawn()).toContain('red building body 0');

    scout.x = 40.5;
    look(mission);
    barracks.finished = true;
    rememberBuildings(mission);
    expect(drawn()).toContain('red building body 0');
    mission.buildings = [];
    rememberBuildings(mission);
    expect(drawn()).toContain('red building body 0');

    scout.x = 21.5;
    look(mission);
    rememberBuildings(mission);
    expect(drawn()).not.toContainEqual(expect.stringContaining('building'));
  });

  it('lays the fog over the whole map, over units and buildings and under shots', () => {
    const { mission, screen, drawn } = setUp();
    createUnit(mission, 'mainTank', 'blue', 24.5, 24.5);
    placeBuilding(mission, 'barracks', 'red', 26, 24, { finished: true });
    look(mission);
    rememberBuildings(mission);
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
    const images = drawn([{ event, ageMs: 0 }]);
    expect(images.at(-1)).toBe('fog');
    expect(images.filter((image) => image === 'fog')).toHaveLength(1);
    expect(screen.images.at(-1)).toMatchObject({
      x: 80 - 24 * 20,
      y: 60 - 24 * 20,
      width: 64 * 20,
      height: 64 * 20,
      alpha: 1,
      transform: [1, 0, 0, 1, 0, 0],
    });
    expect(screen.order.indexOf('shape')).toBeGreaterThan(screen.order.lastIndexOf('image'));
  });
});

describe('CanvasRenderer muzzle flashes over the fog (D-27.7)', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp() {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const aim = new TurretAim();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: () => undefined,
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    /** The stars drawn for the shots, after checking that they are over the fog. */
    const stars = (shots: FrameInput['shots']) => {
      screen.shapes.length = 0;
      screen.images.length = 0;
      screen.order.length = 0;
      look(mission);
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        shots,
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim,
        box: undefined,
        selected: new Set<number>(),
      });
      const found = screen.shapes.filter(
        ({ steps }) => steps.length === 16 && steps.every((step) => step.startsWith('lineTo')),
      );
      // The fog is the last image, so a shape after it is over it.
      if (found.length > 0) {
        expect(screen.order.indexOf('shape')).toBeGreaterThan(screen.order.lastIndexOf('image'));
      }
      return found;
    };
    return { mission, stars, aim };
  }

  it('flashes for a shooter that the fog hides', () => {
    const { mission, stars } = setUp();
    const enemy = createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    enemy.turretAngle = enemy.prevTurretAngle = Math.PI;
    const found = stars([{ event: firedBy(enemy), ageMs: 0 }]);
    expect(found).toHaveLength(1);
    // At the muzzle of the unit, which points left, and not the way the shot goes.
    expect(found[0]?.transform[0]).toBeLessThan(0);
    expect(found[0]?.transform[4]).toBeLessThan((24.5 - 20) * 20);
  });

  it('flashes for a shooter that was destroyed as it fired', () => {
    const { mission, stars } = setUp();
    const enemy = createUnit(mission, 'rocketInfantry', 'red', 24.5, 24.5);
    mission.units = [];
    expect(stars([{ event: firedBy(enemy), ageMs: 0 }])).toHaveLength(1);
  });

  it('flashes for a gun turret that the fog hides, at its barrels', () => {
    const { mission, stars, aim } = setUp();
    const { id } = placeBuilding(mission, 'gunTurret', 'red', 24, 24, { finished: true });
    const event: Shot['event'] = {
      type: 'fired',
      weapon: 'gunTurret',
      faction: 'red',
      shooterId: id,
      targetId: 0,
      fromX: 24.5,
      fromY: 24.5,
      toX: 28.5,
      toY: 24.5,
    };
    mission.events = [event];
    aim.record(mission, 'blue');
    const [flash, ...others] = stars([{ event, ageMs: 0 }]);
    expect(others).toEqual([]);
    const [a = 0, b = 0] = flash?.transform ?? [];
    // A frame shows the start of the tick, when the gun hadn't turned yet.
    expect(Math.cos(Math.atan2(b, a) - idleGunAngle(id))).toBeCloseTo(1);
  });

  it('flashes no longer than 80 ms', () => {
    const { mission, stars } = setUp();
    const enemy = createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    expect(stars([{ event: firedBy(enemy), ageMs: 80 }])).toEqual([]);
  });
});

describe('CanvasRenderer range outlines (AC-APP-006.3)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  let mission: MissionState;
  /** The radii of the circles of the last frame that was drawn. */
  const radii: number[] = [];

  function setUp() {
    mission = noUnits({ covered: true });
    mission.buildings = [];
    const tank = createUnit(mission, 'mainTank', 'blue', 24.5, 24.5);
    look(mission);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    /** What was painted, in order. */
    const painted: string[] = [];
    const drawImage = context.drawImage.bind(context) as (
      source: CanvasImageSource,
      ...at: [number, number, number, number]
    ) => void;
    const fillRect = context.fillRect.bind(context);
    const stroke = context.stroke.bind(context) as () => void;
    context.drawImage = ((source: HTMLCanvasElement, ...at: [number, number, number, number]) => {
      const isMask = source.width === mission.map.width && source.height === mission.map.height;
      painted.push(isMask ? 'fog' : 'image');
      drawImage(source, ...at);
    }) as typeof context.drawImage;
    context.fillRect = (...rect) => {
      // A health bar is 4 pixels high.
      painted.push(rect[3] === 4 ? 'bar' : 'rect');
      fillRect(...rect);
    };
    const arc = context.arc.bind(context);
    context.arc = (...args) => {
      radii.push(args[2]);
      arc(...args);
    };
    context.stroke = () => {
      const isRange =
        context.strokeStyle === RANGE_INK.sight || context.strokeStyle === RANGE_INK.reach;
      painted.push(isRange ? 'range' : 'line');
      stroke();
    };
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    return (ranges?: boolean, weaponRanges?: WeaponRanges) => {
      painted.length = 0;
      radii.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        box: undefined,
        selected: new Set([tank.id]),
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        shots: [],
        explosions: [],
        ranges,
        weaponRanges,
      });
      return painted;
    };
  }

  it('reaches as far as the ranges of the frame, or else of the mission (AC-APP-006.7)', () => {
    const drawn = setUp();
    drawn(true);
    expect(radii).toContain(VALUES.weapons.mainTank.range * 20 - 2);
    drawn(true, { ...startingRanges(), mainTank: 9 });
    expect(radii).toContain(9 * 20 - 2);
    mission.ranges.mainTank = 3;
    drawn(true);
    expect(radii).toContain(3 * 20 - 2);
  });

  it('draws them only when asked to', () => {
    const drawn = setUp();
    expect(drawn()).not.toContain('range');
    expect(drawn(false)).not.toContain('range');
    expect(drawn(true)).toContain('range');
  });

  it('draws them over the fog and under the health bars', () => {
    const painted = setUp()(true);
    expect(painted.indexOf('fog')).toBeGreaterThanOrEqual(0);
    expect(painted.indexOf('range')).toBeGreaterThan(painted.indexOf('fog'));
    expect(painted.lastIndexOf('range')).toBeLessThan(painted.indexOf('bar'));
  });
});

describe('CanvasRenderer with the fog hidden (AC-APP-006.4)', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp() {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const keys = new WeakMap<object, string>();
    /** The canvas of the fog's mask, to read what was last drawn on it. */
    let mask: ReturnType<typeof fakeCanvas> | undefined;
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(
      screen.canvas,
      (width, height) => {
        const made = fakeCanvas(width, height);
        if (width === mission.map.width && height === mission.map.height) mask = made;
        return made.canvas;
      },
      () => undefined,
      {
        draw: (context, { faction, part, layer }) =>
          keys.set(context.canvas, `${faction} ${part} ${layer}`),
        reach: () => 0.5,
      },
      'blue',
      {
        draw: (context, { type, faction, step, look, part }) =>
          keys.set(context.canvas, `${faction} ${type} ${part} ${step} ${look}`),
        reach: () => 0.5,
      },
    );
    renderer.resize(160, 120, 1);
    /** What a frame draws, in order. */
    const drawn = (fogHidden?: boolean, artOnly?: boolean) => {
      screen.images.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        box: undefined,
        selected: new Set<number>(),
        fogHidden,
        artOnly,
      });
      return screen.images.map(({ source }) => {
        const { width, height } = source as HTMLCanvasElement;
        const isMask = width === mission.map.width && height === mission.map.height;
        return isMask ? 'fog' : (keys.get(source as object) ?? 'terrain');
      });
    };
    return { mission, drawn, fogPixels: () => mask?.pixels() };
  }

  it('draws no fog, and enemy units out of sight with the mark of an enemy', () => {
    const { mission, drawn } = setUp();
    createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    look(mission);
    const images = drawn(true);
    expect(images).not.toContain('fog');
    expect(images).toContain('red hull body');
    expect(images).toContain('red mark body');
  });

  it('draws only the artwork if asked to: no mark of an enemy, and enough fuel (AC-APP-009.4)', () => {
    const { mission, drawn } = setUp();
    createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    placeBuilding(mission, 'barracks', 'red', 24, 25, { finished: true });
    expect(drawn(true)).toEqual(
      expect.arrayContaining(['red mark body', `red barracks body ${BUILDING_STEPS} dark`]),
    );
    const images = drawn(true, true);
    expect(images).toContain('red hull body');
    expect(images).toContain(`red barracks body ${BUILDING_STEPS} full`);
    expect(images).not.toContainEqual(expect.stringContaining('mark'));
  });

  it('changes nothing unless the fog is hidden', () => {
    const { mission, drawn } = setUp();
    createUnit(mission, 'mainTank', 'red', 24.5, 24.5);
    look(mission);
    for (const images of [drawn(), drawn(false)]) {
      expect(images).toContain('fog');
      expect(images).not.toContainEqual(expect.stringContaining('red'));
    }
  });

  const bodies = (images: string[]) => images.filter((image) => image.includes(' body '));
  const finished = { finished: true };

  it('draws every enemy building as it is now: never seen, or risen since it was', () => {
    const { mission, drawn } = setUp();
    const barracks = placeBuilding(mission, 'barracks', 'red', 24, 24, { finished: false });
    look(mission);
    rememberBuildings(mission);
    expect(bodies(drawn(true))).toEqual(['red barracks body 0 full']);
    expect(drawn(true)).toContain(`red barracks mark ${BUILDING_STEPS} full`);

    // Seen while it was starting to rise, and finished out of sight.
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    rememberBuildings(mission);
    // Once, although the player remembers it too.
    expect(bodies(drawn(true))).toEqual(['red barracks body 0 full']);
    scout.x = 40.5;
    look(mission);
    barracks.finished = true;
    rememberBuildings(mission);
    expect(bodies(drawn(true))).toEqual([`red barracks body ${BUILDING_STEPS} dark`]);
  });

  it('draws no building where a remembered one is gone', () => {
    const { mission, drawn } = setUp();
    placeBuilding(mission, 'barracks', 'red', 24, 24, finished);
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    rememberBuildings(mission);
    scout.x = 40.5;
    look(mission);
    mission.buildings = [];
    rememberBuildings(mission);
    expect(mission.vision.blue.remembered).toHaveLength(1);
    expect(drawn(true)).not.toContainEqual(expect.stringContaining('barracks'));
  });

  it("shows the fuel of each faction on its buildings, not the player's on an enemy's", () => {
    const { mission, drawn } = setUp();
    const looks = () =>
      bodies(drawn(true))
        .filter((image) => image.includes('barracks'))
        .map((image) => `${image.split(' ')[0]} ${image.split(' ').at(-1)}`)
        .sort();
    placeBuilding(mission, 'barracks', 'blue', 22, 22, finished);
    placeBuilding(mission, 'barracks', 'red', 24, 22, finished);
    placeBuilding(mission, 'fuelPlant', 'red', 26, 22, finished);
    expect(looks()).toEqual(['blue dark', 'red full']);
    // Red needs as much as its plant makes, so it is short during a flare only.
    placeBuilding(mission, 'vehicleFactory', 'red', 2, 34, finished);
    placeBuilding(mission, 'vehicleFactory', 'red', 6, 34, finished);
    expect(looks()).toEqual(['blue dark', 'red full']);
    mission.tick = secondsToTicks(VALUES.flares.first);
    expect(looks()).toEqual(['blue dark', 'red slowed']);
  });

  it('brings the fog back with what was seen in the meantime, and buildings as last seen', () => {
    const { mission, drawn, fogPixels } = setUp();
    const barracks = placeBuilding(mission, 'barracks', 'red', 24, 24, { finished: false });
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    /** As at the end of a tick in which the scout has got to a place. */
    const goTo = (x: number, y: number) => {
      Object.assign(scout, { x, y, prevX: x, prevY: y });
      look(mission);
      rememberBuildings(mission);
    };
    const fogAt = (x: number, y: number) => fogPixels()?.[(y * mission.map.width + x) * 4 + 3];
    goTo(21.5, 24.5);
    goTo(50.5, 50.5);
    drawn();
    expect(fogAt(40, 10)).toBe(COVERED_ALPHA);

    drawn(true);
    // Seen while the fog was hidden, and left again before it came back.
    goTo(40.5, 10.5);
    drawn(true);
    goTo(50.5, 50.5);
    barracks.finished = true;
    rememberBuildings(mission);
    expect(bodies(drawn(true))).toContain(`red barracks body ${BUILDING_STEPS} dark`);

    const images = drawn(false);
    expect(images).toContain('fog');
    expect(fogAt(40, 10)).toBe(DIMMED_ALPHA);
    expect(fogAt(50, 50)).toBe(0);
    expect(fogAt(10, 50)).toBe(COVERED_ALPHA);
    expect(bodies(images)).toEqual(['red barracks body 0 full']);
  });
});

describe('CanvasRenderer and the mission (AC-APP-006.4)', () => {
  it('leaves the mission the same whether the fog is drawn or hidden', () => {
    // The whole map on the screen, so that everything on it gets drawn.
    const camera = { centre: { x: 32, y: 32 }, zoom: 10, viewport: { width: 640, height: 640 } };
    const run = (fogHidden: boolean) => {
      const mission = createMission({ scenario: TEST_MISSION, seed: 7 });
      // Something to raid, and a raid that starts at once.
      placeBuilding(mission, 'substrateRefinery', 'blue', 12, 28, { finished: true });
      mission.raids.nextTick = mission.tick + 1;
      const art = { draw: () => undefined, reach: () => 0.5 };
      const renderer = new CanvasRenderer(
        fakeCanvas().canvas,
        fakeCanvasFactory,
        () => undefined,
        art,
        'blue',
        art,
      );
      renderer.resize(640, 640, 1);
      const unitIds = mission.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
      const move = { type: 'move', faction: 'blue', unitIds, x: 40.5, y: 20.5 } as const;
      const motion = new UnitMotion();
      for (let i = 0; i < secondsToTicks(20); i++) {
        tick(mission, i === 0 ? [move] : []);
        motion.record(mission.units);
        renderer.render({
          camera,
          state: mission,
          alpha: 0.5,
          marks: [],
          shots: [],
          explosions: [],
          motion,
          recoil: new Recoil(),
          aim: new TurretAim(),
          box: undefined,
          selected: new Set(unitIds),
          ranges: true,
          fogHidden,
        });
      }
      return mission;
    };
    const hidden = run(true);
    expect(hidden.raids.active).toHaveLength(1);
    expect(hidden.raids.active[0]?.unitIds.length).toBeGreaterThan(0);
    expect(hidden).toEqual(run(false));
  });
});

describe('CanvasRenderer busy signs (AC-BLD-005.1)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** Draws a frame with a busy barracks selected, and lists what was painted, in order. */
  function frame(
    mutate?: (mission: MissionState) => void,
    faction: Faction = 'blue',
    select = true,
  ): string[] {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const barracks = placeBuilding(mission, 'barracks', faction, 24, 24, { finished: true });
    barracks.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
    // So that no lack of fuel gives it a sign of its own.
    addFarOff(mission, 'fuelPlant', faction);
    mutate?.(mission);
    look(mission);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const painted: string[] = [];
    const drawImage = context.drawImage.bind(context) as (
      source: CanvasImageSource,
      ...at: [number, number, number, number]
    ) => void;
    const fillRect = context.fillRect.bind(context);
    const fill = context.fill.bind(context) as () => void;
    context.drawImage = ((source: HTMLCanvasElement, ...at: [number, number, number, number]) => {
      const isMask = source.width === mission.map.width && source.height === mission.map.height;
      painted.push(isMask ? 'fog' : 'image');
      drawImage(source, ...at);
    }) as typeof context.drawImage;
    context.fillRect = (...rect) => {
      painted.push(rect[3] === 4 ? 'bar' : 'rect');
      fillRect(...rect);
    };
    context.fill = () => {
      if (context.fillStyle === INTERFACE_INK.busyDisc) painted.push('sign');
      fill();
    };
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set(select ? [barracks.id] : []),
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      shots: [],
      explosions: [],
    });
    return painted;
  }

  it('draws a sign on a busy building of the player, selected or not', () => {
    expect(frame()).toContain('sign');
    expect(frame(undefined, 'blue', false)).toContain('sign');
  });

  it('draws none on an idle building or an enemy one', () => {
    expect(frame((mission) => mission.buildings[0]?.production?.queue.splice(0))).not.toContain(
      'sign',
    );
    expect(frame(undefined, 'red')).not.toContain('sign');
  });

  it('draws it over the fog and under the health bars', () => {
    const painted = frame();
    expect(painted.indexOf('fog')).toBeGreaterThanOrEqual(0);
    expect(painted.indexOf('sign')).toBeGreaterThan(painted.lastIndexOf('fog'));
    expect(painted.indexOf('sign')).toBeLessThan(painted.indexOf('bar'));
  });
});

describe('CanvasRenderer overcharging (REQ-BLD-008)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  const SEEN = { finished: true };

  /** The inks of a frame, with buildings that the player sees at first. */
  function inks(set: (mission: MissionState) => void, later?: (mission: MissionState) => void) {
    const mission = noUnits();
    mission.buildings = [];
    set(mission);
    rememberBuildings(mission);
    later?.(mission);
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    const draw = (fogHidden: boolean) =>
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        box: undefined,
        selected: new Set(),
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        shots: [],
        explosions: [],
        fogHidden,
      });
    draw(false);
    const usual = [...screen.rectInks, ...screen.shapeInks];
    screen.rectInks.length = screen.shapeInks.length = 0;
    draw(true);
    return { usual, fogHidden: [...screen.rectInks, ...screen.shapeInks] };
  }

  const bank = (faction: Faction, share: number) => (mission: MissionState) => {
    const building = placeBuilding(mission, 'capacitorBank', faction, 24, 24, SEEN);
    building.charge = share * VALUES.overcharge.capacity;
  };

  it('shows what a bank holds on it (AC-BLD-008.3)', () => {
    expect(inks(bank('blue', 0.5)).usual).toContain(BUILDING_INK.charge);
    expect(inks(bank('blue', 0)).usual).not.toContain(BUILDING_INK.charge);
  });

  it("doesn't tell how full an enemy's bank is, unless the fog is hidden", () => {
    const { usual, fogHidden } = inks(bank('red', 0.5));
    expect(usual).not.toContain(BUILDING_INK.charge);
    expect(fogHidden).toContain(BUILDING_INK.charge);
  });

  it('marks what an overcharge helps while it lasts', () => {
    const barracks = (mission: MissionState) =>
      void placeBuilding(mission, 'barracks', 'blue', 24, 24, SEEN);
    expect(inks(barracks).usual).not.toContain(INTERFACE_INK.overcharge);
    const { usual } = inks(barracks, (mission) => {
      mission.surges.blue = { kind: 'overcharge', endTick: mission.tick + 1 };
    });
    expect(usual).toContain(INTERFACE_INK.overcharge);
  });
});

describe('CanvasRenderer shields (AC-UNT-017.8)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** Draws a selected carrier that was just hit, and says what was painted. */
  function draw(change: Partial<FrameInput> = {}, set?: (mission: MissionState) => void) {
    const mission = noUnits();
    mission.buildings = [];
    set?.(mission);
    const carrier = createUnit(mission, 'shieldCarrier', 'blue', 24, 24);
    const { id } = carrier;
    const shieldHits = new ShieldHits();
    shieldHits.record([
      { type: 'shieldHit', carrierId: id, targetId: id, faction: 'blue', x: 24, y: 24 },
    ]);
    shieldHits.update(0);
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set([id]),
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      shots: [],
      explosions: [],
      shieldHits,
      ...change,
    });
    return screen;
  }

  it('are drawn under the units, their rings and their health bars', () => {
    const { order, shapeInks } = draw();
    // The place of each shape among all that was painted.
    const places = order.flatMap((kind, i) => (kind === 'shape' ? [i] : []));
    const placeOf = (ink: string) => places[shapeInks.indexOf(ink)] ?? -1;
    // The sprite of the unit is painted between the terrain and the end.
    const firstSprite = order.indexOf('image', placeOf(INTERFACE_INK.shield));
    expect(placeOf(INTERFACE_INK.shield)).toBeGreaterThan(-1);
    expect(placeOf(INTERFACE_INK.shieldHit)).toBeGreaterThan(-1);
    expect(placeOf(INTERFACE_INK.shield)).toBeLessThan(placeOf(INTERFACE_INK.select));
    expect(placeOf(INTERFACE_INK.shieldHit)).toBeLessThan(firstSprite);
    expect(firstSprite).toBeLessThan(order.lastIndexOf('rect'));
    expect(order.lastIndexOf('image')).toBeGreaterThan(firstSprite);
  });

  it('are drawn under buildings, which they do not cover', () => {
    const { order, shapeInks, images } = draw({}, (mission) => {
      placeBuilding(mission, 'barracks', 'blue', 25, 24, { finished: true });
    });
    const shapes = order.flatMap((kind, i) => (kind === 'shape' ? [i] : []));
    const pictures = order.flatMap((kind, i) => (kind === 'image' ? [i] : []));
    // The middle of the barracks, which nothing else is drawn at.
    const { width } = VALUES.buildings.barracks.size;
    const at = images.findIndex(
      ({ transform }) => transform[4] === 80 + (1 + width / 2) * camera.zoom,
    );
    expect(at).toBeGreaterThan(-1);
    expect(shapes[shapeInks.indexOf(INTERFACE_INK.shield)]).toBeLessThan(pictures[at] ?? -1);
  });

  it('are left out on the artwork screen, where rings would cross its other units', () => {
    expect(draw({ artOnly: true }).shapeInks).not.toContain(INTERFACE_INK.shield);
  });
});

describe('CanvasRenderer fuel signs (AC-ECO-004.7)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp(faction: Faction = 'blue', type: BuildingType = 'barracks') {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const building = placeBuilding(mission, type, faction, 24, 24, { finished: true });
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    /** Draws a frame, and counts the signs in it. */
    const signs = (frame: Partial<FrameInput> = {}) => {
      screen.shapeInks.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        box: undefined,
        selected: new Set<number>(),
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        ...frame,
      });
      return screen.shapeInks.filter((ink) => ink === INTERFACE_INK.noFuelBolt).length;
    };
    return { mission, building, screen, signs };
  }

  it('draws one on a building of the player that has no fuel', () => {
    expect(setUp().signs()).toBe(1);
  });

  it('draws one during a flare that causes a shortage, and none before it', () => {
    const { mission, signs } = setUp();
    addFarOff(mission, 'fuelPlant');
    addFarOff(mission, 'vehicleFactory');
    addFarOff(mission, 'vehicleFactory');
    // 100 of 100.
    expect(signs()).toBe(0);
    mission.tick = secondsToTicks(VALUES.flares.first + 10);
    // On the barracks, which is the only one of them on the screen.
    expect(signs()).toBe(1);
  });

  it('draws one on an enemy building as it was last seen', () => {
    const { mission, signs } = setUp('red');
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    look(mission);
    rememberBuildings(mission);
    expect(signs()).toBe(1);
    // Fuelled out of sight, which the player doesn't know.
    scout.x = 40.5;
    look(mission);
    addFarOff(mission, 'fuelPlant', 'red');
    rememberBuildings(mission);
    expect(signs()).toBe(1);
  });

  it('draws none on the artwork screen, which shows enough fuel (AC-APP-009.4)', () => {
    const { signs } = setUp();
    expect(signs({ fogHidden: true, artOnly: true })).toBe(0);
    expect(signs({ fogHidden: true })).toBe(1);
  });

  it('draws it over the fog and under the health bars', () => {
    const { mission, building, screen, signs } = setUp();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const painted: string[] = [];
    const drawImage = context.drawImage.bind(context) as (
      source: CanvasImageSource,
      ...at: [number, number, number, number]
    ) => void;
    context.drawImage = ((source: HTMLCanvasElement, ...at: [number, number, number, number]) => {
      painted.push('image');
      if (source.width === mission.map.width && source.height === mission.map.height) {
        painted.push('fog');
      }
      drawImage(source, ...at);
    }) as typeof context.drawImage;
    const fillRect = context.fillRect.bind(context);
    context.fillRect = (...rect) => {
      painted.push(rect[3] === 4 ? 'bar' : 'rect');
      fillRect(...rect);
    };
    const fill = context.fill.bind(context) as () => void;
    context.fill = () => {
      if (context.fillStyle === INTERFACE_INK.noFuelBolt) painted.push('sign');
      fill();
    };
    signs({ selected: new Set([building.id]) });
    expect(painted.indexOf('fog')).toBeGreaterThanOrEqual(0);
    expect(painted.indexOf('sign')).toBeGreaterThan(painted.lastIndexOf('fog'));
    expect(painted.indexOf('sign')).toBeLessThan(painted.indexOf('bar'));
  });
});

describe('CanvasRenderer glow of a jungle (AC-MAP-005.3)', () => {
  const camera = { centre: { x: 8, y: 8 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp(jungle: boolean) {
    const state = noUnits();
    state.map = { ...state.map, dark: true, jungle };
    const screen = fakeCanvas();
    let made = 0;
    const renderer = new CanvasRenderer(
      screen.canvas,
      (width, height) => {
        made++;
        return fakeCanvas(width, height).canvas;
      },
      () => undefined,
      { draw: () => undefined, reach: () => 0.5 },
    );
    renderer.resize(160, 120, 1);
    /** How strong each light is in a frame. The first image is the terrain. */
    const frame = (tick: number, more: Partial<FrameInput> = {}) => {
      state.tick = tick;
      screen.images.length = screen.order.length = screen.rectInks.length = 0;
      renderer.render({
        camera,
        state,
        alpha: 0,
        marks: [],
        box: undefined,
        selected: new Set<number>(),
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        ...more,
      });
      return screen.images.slice(1).map(({ alpha }) => alpha);
    };
    return { frame, made: () => made, screen, state };
  }
  const later = secondsToTicks(GLOW_SECONDS / 4);

  it('is a light over the dusk for every plant in view, and nothing on another map', () => {
    const { frame, screen, state } = setUp(true);
    // The view is 8 by 6 tiles, and a glow reaches into it from the next one.
    const inView = lightsOf(state.map).filter(
      (light) => light && Math.abs(light.x - 8) < 4 && Math.abs(light.y - 8) < 3,
    );
    expect(inView.length).toBeGreaterThan(2);
    const lights = frame(0);
    expect(lights.length).toBeGreaterThanOrEqual(inView.length);
    expect(lights.length).toBeLessThanOrEqual(10 * 8);
    // The ground around the map, the terrain, the dusk, the glow.
    expect(screen.order.slice(0, 4)).toEqual(['rect', 'image', 'rect', 'image']);
    expect(screen.rectInks[1]).toBe(DUSK_TINT);
    for (const light of inView) {
      const middle = (light && [(light.x - 4) * 20, (light.y - 5) * 20]) ?? [];
      const drawn = screen.images.some(
        ({ x, y, width, height }) =>
          Math.abs(x + width / 2 - (middle[0] ?? NaN)) < 1e-6 &&
          Math.abs(y + height / 2 - (middle[1] ?? NaN)) < 1e-6,
      );
      expect(drawn).toBe(true);
    }
    expect(setUp(false).frame(0)).toEqual([]);
  });

  it('pulses without making a picture anew, and stays between faint and full', () => {
    const { frame, made } = setUp(true);
    const first = frame(0);
    const pictures = made();
    expect(frame(later)).not.toEqual(first);
    for (let tick = 0; tick < secondsToTicks(GLOW_SECONDS); tick += 5) {
      for (const alpha of frame(tick)) {
        expect(alpha).toBeGreaterThan(0.4);
        expect(alpha).toBeLessThanOrEqual(1);
      }
    }
    expect(made()).toBe(pictures);
  });

  it('stands still for less motion, and while the mission does', () => {
    const { frame } = setUp(true);
    expect(frame(later, { lessMotion: true })).toEqual(frame(0, { lessMotion: true }));
    expect(frame(later)).toEqual(frame(later));
  });
});

describe('CanvasRenderer ground marks (AC-APP-005.6)', () => {
  it('draws them on the terrain, and under the flare, buildings, units and fog', () => {
    const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
    const mission = noUnits({ covered: true });
    mission.map = { ...mission.map, dark: true };
    mission.buildings = [];
    placeBuilding(mission, 'barracks', 'blue', 24, 24, { finished: true });
    const tank = createUnit(mission, 'mainTank', 'blue', 22, 23);
    const motion = new UnitMotion();
    const groundMarks = new GroundMarks();
    mission.tick = secondsToTicks(VALUES.flares.first + 10);
    for (let i = 0; i < 5; i++) {
      tank.prevX = tank.x;
      tank.x += 0.1;
      look(mission);
      motion.record(mission.units);
      groundMarks.record(mission, motion, 'blue');
    }

    const painted: string[] = [];
    const names = new WeakMap<object, string>();
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage = ((source: HTMLCanvasElement) => {
      const isMask = source.width === mission.map.width && source.height === mission.map.height;
      painted.push(isMask ? 'fog' : (names.get(source) ?? 'terrain'));
    }) as typeof context.drawImage;
    context.fillRect = () => {
      if (context.fillStyle === DUSK_TINT) painted.push('dusk');
      if (context.fillStyle === FLARE_TINT) painted.push('flare');
    };
    const art = (name: string) => ({
      draw: (target: CanvasRenderingContext2D) => names.set(target.canvas, name),
      reach: () => 0.5,
    });
    // Tyre marks are drawn on canvases of their own first.
    const factory: typeof fakeCanvasFactory = (width, height) => {
      const canvas = fakeCanvasFactory(width, height);
      const target = canvas.getContext('2d') as CanvasRenderingContext2D;
      target.fillRect = () => {
        if (target.fillStyle === PALETTE.tyreMark) names.set(canvas, 'marks');
      };
      return canvas;
    };
    const renderer = new CanvasRenderer(
      screen.canvas,
      factory,
      () => undefined,
      art('unit'),
      'blue',
      art('building'),
    );
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      motion,
      recoil: new Recoil(),
      aim: new TurretAim(),
      groundMarks,
      shots: [],
      explosions: [],
    });
    const inOrder = painted.filter((name, i) => name !== painted[i - 1]);
    expect(inOrder).toEqual(['terrain', 'marks', 'dusk', 'flare', 'building', 'unit', 'fog']);
  });
});

describe('CanvasRenderer during a flare (REQ-ECO-006)', () => {
  // Shows x from 20 to 28 and y from 21 to 27, at 20 pixels per tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  const OBJECT = { kind: 'overhang', x: 22, y: 22 } as const;

  /** A mission with an overhang, in which a flare is under way and hurts units. */
  function burning(): MissionState {
    const rows = TEST_MISSION.map.rows.map((row) => [...row]);
    for (const { x, y, kind } of objectTiles(OBJECT)) {
      (rows[y] as string[])[x] = kind === TileKind.Rock ? '#' : 'h';
    }
    const state = createMission({
      scenario: {
        ...TEST_MISSION,
        map: { ...TEST_MISSION.map, rows: rows.map((row) => row.join('')), objects: [OBJECT] },
        flaresHurtUnits: true,
      },
      seed: 1,
    });
    state.units = [];
    state.buildings = [];
    state.tick = (state.flare?.startTick ?? NaN) + 5;
    return state;
  }

  function render(state: MissionState, fogHidden = false) {
    const screen = fakeCanvas();
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, art);
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state,
      alpha: 0,
      marks: [],
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      box: undefined,
      selected: new Set<number>(),
      fogHidden,
    });
    return screen;
  }

  it('marks the shelter the player has discovered, over the fog (AC-MAP-004.4)', () => {
    const state = burning();
    state.vision.blue.revealed[tileIndex(state.map, 24, 24)] = true;
    const { order, shapeInks } = render(state);
    expect(shapeInks).toContain(INTERFACE_INK.select);
    // The fog is the last image, so a shape after it is over it.
    expect(order.lastIndexOf('image')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('shape')).toBeGreaterThan(order.lastIndexOf('image'));
    expect(render(burning()).shapes).toEqual([]);
    expect(render(burning(), true).shapes).not.toEqual([]);
  });

  it('marks the places of the current goals over the fog (AC-STO-003.3)', () => {
    const state = burning();
    state.flare = null;
    const { story } = createMission({ scenario: ARRIVAL_FEE, seed: 1 });
    if (!story) throw new Error('no story');
    const place = { x: camera.centre.x, y: camera.centre.y };
    story.goals = [
      { id: 'goal', done: false, count: null, ticksLeft: null, place, otherPlaces: [] },
    ];
    expect(render(state).shapeInks).not.toContain(INTERFACE_INK.goal);
    state.story = story;
    const { order, shapeInks } = render(state);
    expect(shapeInks).toContain(INTERFACE_INK.goal);
    expect(order.lastIndexOf('shape')).toBeGreaterThan(order.lastIndexOf('image'));
  });

  it('shows heat and a health bar over a unit in the open that the player sees (AC-ECO-006.4)', () => {
    const state = burning();
    createUnit(state, 'rifleInfantry', 'blue', 26.5, 22.5);
    createUnit(state, 'rifleInfantry', 'red', 21.5, 25.5);
    // Seen: the fog is only over what nobody sees.
    state.vision.blue.watchers.fill(1);
    state.vision.blue.revealed.fill(true);
    const seen = render(state);
    expect(seen.shapeInks.filter((ink) => ink === FLARE_INK.heat)).toHaveLength(6);
    expect(seen.rectInks.filter((ink) => ink === INTERFACE_INK.healthGood)).toHaveLength(2);
    state.flaresHurtUnits = false;
    expect(render(state).shapeInks).not.toContain(FLARE_INK.heat);
  });

  it('shows no heat over an enemy that the fog hides', () => {
    const state = burning();
    createUnit(state, 'rifleInfantry', 'red', 26.5, 22.5);
    expect(render(state).shapeInks).not.toContain(FLARE_INK.heat);
    expect(render(state, true).shapeInks).toContain(FLARE_INK.heat);
  });
});

describe('CanvasRenderer repairs (AC-UNT-008.6)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** Draws a frame with a bot at work on a tank, and lists what was painted, in order. */
  function frame(faction: Faction = 'blue', fogHidden = false): string[] {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const tank = createUnit(mission, 'mainTank', faction, 24.5, 24.5);
    tank.health -= 50;
    const bot = createUnit(mission, 'repairBot', faction, 23.4, 24.5);
    bot.order = { type: 'repair', targetId: tank.id, chase: null };
    look(mission);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const painted: string[] = [];
    const drawImage = context.drawImage.bind(context) as (
      source: CanvasImageSource,
      ...at: [number, number, number, number]
    ) => void;
    const fill = context.fill.bind(context) as () => void;
    const stroke = context.stroke.bind(context) as () => void;
    context.drawImage = ((source: HTMLCanvasElement, ...at: [number, number, number, number]) => {
      const isMask = source.width === mission.map.width && source.height === mission.map.height;
      painted.push(isMask ? 'fog' : 'image');
      drawImage(source, ...at);
    }) as typeof context.drawImage;
    context.fill = () => {
      if (context.fillStyle === INTERFACE_INK.busyDisc) painted.push('sign');
      fill();
    };
    context.stroke = () => {
      if (context.strokeStyle === REPAIR_INK.spark) painted.push('spark');
      stroke();
    };
    const art = { draw: () => undefined, reach: () => 0.5 };
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      art,
      'blue',
      art,
    );
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      box: undefined,
      selected: new Set<number>(),
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      shots: [],
      explosions: [],
      fogHidden,
    });
    return painted;
  }

  it('draws sparks and a sign over the fog', () => {
    const painted = frame();
    expect(painted.indexOf('fog')).toBeGreaterThanOrEqual(0);
    expect(painted.indexOf('spark')).toBeGreaterThan(painted.lastIndexOf('fog'));
    expect(painted.indexOf('sign')).toBeGreaterThan(painted.indexOf('spark'));
  });

  it('shows an enemy repair that is out of sight only with the fog hidden', () => {
    expect(frame('red')).not.toContain('spark');
    expect(frame('red')).not.toContain('sign');
    expect(frame('red', true)).toContain('sign');
  });
});

describe('CanvasRenderer harvesters (AC-APP-005.9, 005.10)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function setUp(faction: Faction = 'blue') {
    const mission = noUnits();
    mission.buildings = [];
    const harvester = createUnit(mission, 'harvester', faction, 24.5, 24.5);
    orderGather(mission, harvester, 24.5, 24.5);
    const work = harvester.harvest as Harvest;
    const sprites = new WeakMap<object, { layer: string; frame: number }>();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (context, { part, layer, frame }) => {
        if (part === 'hull') sprites.set(context.canvas, { layer, frame });
      },
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    /** The layers of its hull in the order they are drawn, with their frame and opacity. */
    const hull = (lessMotion = false, alpha = 0) => {
      screen.images.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha,
        marks: [],
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        recoil: new Recoil(),
        aim: new TurretAim(),
        box: undefined,
        selected: new Set<number>(),
        lessMotion,
      });
      return screen.images.flatMap(({ source, alpha: opacity }) => {
        const sprite = sprites.get(source as object);
        return sprite ? [{ ...sprite, opacity }] : [];
      });
    };
    const glow = (lessMotion?: boolean, alpha?: number) =>
      hull(lessMotion, alpha).find(({ layer }) => layer === 'glow')?.opacity;
    return { mission, harvester, work, hull, glow };
  }

  it.each(['blue', 'red'] as const)('shows the load of a %s one in its top only', (faction) => {
    const { work, hull } = setUp(faction);
    const frames = () => hull().map(({ layer, frame }) => `${layer} ${frame}`);
    expect(frames()).toEqual(['shadow 0', 'shade 0', 'body 0', 'top 0']);
    work.load = VALUES.economy.harvesterLoad / 2;
    expect(frames()).toEqual(['shadow 0', 'shade 0', 'body 0', 'top 3']);
  });

  it('counts the crystals by what research lets it carry', () => {
    const { mission, work, hull } = setUp();
    work.load = VALUES.economy.harvesterLoad;
    expect(hull().at(-1)?.frame).toBe(6);
    mission.bonuses = ['largerLoads'];
    expect(hull().at(-1)?.frame).toBeLessThan(6);
  });

  it('pulses between the bed and the crystals while it works, by the ticks of the mission', () => {
    const { mission, harvester, work, hull, glow } = setUp();
    mission.tick = TICK_RATE / 2;
    expect(glow()).toBeUndefined();
    work.phase = 'gathering';
    expect(hull().map(({ layer }) => layer)).toEqual(['shadow', 'shade', 'body', 'glow', 'top']);
    expect(hull().at(-1)?.opacity).toBe(1);
    expect(glow()).toBeCloseTo(1);
    mission.tick += TICK_RATE / 4;
    expect(glow()).toBeCloseTo(0.5);
    expect(glow(false, 0.9)).toBeLessThan(0.5);
    work.phase = 'waiting';
    expect(glow()).toBeUndefined();
    work.phase = 'unloading';
    expect(glow()).toBeCloseTo(0.5);
    startTravel(harvester, 26.5, 24.5);
    expect(glow()).toBeUndefined();
  });

  it('stands still for a device that asks for less motion (AC-APP-005.12)', () => {
    const { mission, work, glow } = setUp();
    mission.tick = TICK_RATE / 2;
    work.phase = 'gathering';
    expect(glow(false)).toBeCloseTo(1);
    expect(glow(true)).toBeUndefined();
  });
});

describe('CanvasRenderer buildings at work (AC-APP-005.11, 005.12)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
  const FINISHED = { finished: true };

  function setUp() {
    const mission = noUnits({ covered: true });
    mission.buildings = [];
    const buildingMotion = new BuildingMotion();
    const parts = new WeakMap<object, string>();
    const screen = fakeCanvas();
    const renderer = new CanvasRenderer(
      screen.canvas,
      fakeCanvasFactory,
      () => undefined,
      { draw: () => undefined, reach: () => 0.5 },
      'blue',
      { draw: (context, { part }) => parts.set(context.canvas, part), reach: () => 0.5 },
    );
    renderer.resize(160, 120, 1);
    /** The lights and waves in a frame. Two frames differ only if something moved. */
    const drawn = (input: Partial<FrameInput> = {}) => {
      screen.images.length = 0;
      screen.shapes.length = 0;
      screen.shapeInks.length = 0;
      renderer.render({
        camera,
        state: mission,
        alpha: 0,
        marks: [],
        shots: [],
        explosions: [],
        motion: new UnitMotion(),
        buildingMotion,
        recoil: new Recoil(),
        aim: new TurretAim(),
        box: undefined,
        selected: new Set<number>(),
        ...input,
      });
      return {
        lights: screen.images
          .filter(({ source }) => parts.get(source as object) === 'light')
          .map(({ transform, alpha }) => ({ x: transform[4] ?? 0, y: transform[5] ?? 0, alpha })),
        waves: screen.shapes.filter((_, i) => screen.shapeInks[i] === BUILDING_INK.wave),
        bodies: screen.images
          .filter(({ source }) => parts.get(source as object) === 'body')
          .map(({ alpha }) => alpha),
        /** The way each dish points, as the transform of its sprite. */
        dishes: screen.images
          .filter(({ source }) => parts.get(source as object) === 'gun')
          .map(({ transform }) => transform.map((n) => Math.round(n * 1e6) / 1e6)),
      };
    };
    /** Lets time pass for the animations, as at the end of every tick. */
    const work = (ticks = 7) => {
      look(mission);
      rememberBuildings(mission);
      for (let i = 0; i < ticks; i++) buildingMotion.record(mission);
    };
    return { mission, drawn, work };
  }

  it('moves the light to the right along the stripe of a plant', () => {
    const { mission, drawn, work } = setUp();
    // The first building starts early enough in its round to get no further than its end.
    const plant = placeBuilding(mission, 'fuelPlant', 'blue', 24, 22, FINISHED);
    plant.id = 0;
    work();
    const [before] = drawn().lights;
    work();
    const [after] = drawn().lights;
    expect(after?.x).toBeGreaterThan(before?.x ?? NaN);
    // The middle of the stripe is 0.28 tiles below that of the plant, at (25, 23).
    expect(after?.y).toBeCloseTo(40 + 0.28 * 20);
    expect(before?.x).toBeGreaterThan(100 - 0.9 * 20);
    expect(after?.alpha).toBeGreaterThan(before?.alpha ?? NaN);
    // Between two ticks too.
    expect(drawn({ alpha: 0.5 }).lights[0]?.x).toBeGreaterThan(after?.x ?? NaN);
  });

  it('moves the waves of a pump with fuel, and stops them without', () => {
    const { mission, drawn, work } = setUp();
    placeBuilding(mission, 'waterPump', 'blue', 24, 22, FINISHED);
    const plant = placeBuilding(mission, 'fuelPlant', 'blue', 26, 22, FINISHED);
    work();
    const before = drawn().waves;
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject({ alpha: 1, transform: [20, 0, 0, 20, 100, 40] });
    work();
    const after = drawn().waves;
    expect(after).not.toEqual(before);
    mission.buildings = mission.buildings.filter((building) => building !== plant);
    work();
    const stopped = drawn().waves;
    expect(stopped[0]?.alpha).toBeCloseTo(1 - FUEL_DIMMING.dark);
    work();
    expect(drawn().waves).toEqual(stopped);
    expect(drawn({ alpha: 0.7 }).waves).toEqual(stopped);
  });

  it('turns the dish of a radar while it works, and stops it without fuel (AC-RAD-001.3)', () => {
    const { mission, drawn, work } = setUp();
    placeBuilding(mission, 'radar', 'blue', 24, 22, FINISHED);
    const plant = placeBuilding(mission, 'fuelPlant', 'blue', 26, 22, FINISHED);
    work();
    const before = drawn().dishes;
    expect(before).toHaveLength(1);
    // It turns round one point.
    expect(before[0]?.[4]).toBe(100);
    work();
    const after = drawn().dishes;
    expect(after).not.toEqual(before);
    expect(after[0]?.slice(4)).toEqual(before[0]?.slice(4));
    mission.buildings = mission.buildings.filter((building) => building !== plant);
    work();
    const stopped = drawn().dishes;
    work();
    expect(drawn({ alpha: 0.7 }).dishes).toEqual(stopped);
  });

  it.each(['fuelPlant', 'waterPump', 'radar'] as const)(
    'draws what comes after a %s at full opacity',
    (type) => {
      const { mission, drawn, work } = setUp();
      // Without fuel, a pump and its waves are dim. A plant's light is never at full opacity.
      placeBuilding(mission, type, 'blue', 24, 22, FINISHED);
      placeBuilding(mission, 'barracks', 'blue', 26, 22, FINISHED);
      work();
      expect(drawn().bodies).toEqual([1, 1]);
    },
  );

  it('shows nothing on a building that is rising', () => {
    const { mission, drawn, work } = setUp();
    placeBuilding(mission, 'waterPump', 'blue', 24, 22, { finished: false });
    placeBuilding(mission, 'fuelPlant', 'blue', 26, 22, { finished: false });
    placeBuilding(mission, 'radar', 'blue', 22, 22, { finished: false });
    work();
    expect(drawn()).toMatchObject({ lights: [], waves: [], dishes: [] });
  });

  it.each([
    ['asks for less motion', { lessMotion: true }],
    ['shows only the artwork, which has no motion', { buildingMotion: undefined }],
  ])('stands still for a screen that %s', (_name, input: Partial<FrameInput>) => {
    const { mission, drawn, work } = setUp();
    placeBuilding(mission, 'waterPump', 'blue', 24, 22, FINISHED);
    placeBuilding(mission, 'fuelPlant', 'blue', 26, 22, FINISHED);
    placeBuilding(mission, 'radar', 'blue', 22, 22, FINISHED);
    work();
    const before = drawn(input);
    expect(before.dishes).toHaveLength(1);
    expect(before.lights).toEqual([]);
    expect(before.waves).toHaveLength(1);
    work();
    expect(drawn(input)).toEqual(before);
  });

  it("moves an enemy's only while the player sees them, or with the fog hidden", () => {
    const { mission, drawn, work } = setUp();
    placeBuilding(mission, 'waterPump', 'red', 24, 22, FINISHED);
    placeBuilding(mission, 'fuelPlant', 'red', 26, 22, FINISHED);
    const scout = createUnit(mission, 'mainTank', 'blue', 21.5, 24.5);
    work();
    const seen = drawn();
    expect(seen.lights).toHaveLength(1);
    work();
    expect(drawn().waves).not.toEqual(seen.waves);

    scout.x = 40.5;
    work();
    const remembered = drawn();
    expect(remembered.lights).toEqual([]);
    expect(remembered.waves).toHaveLength(1);
    work();
    expect(drawn()).toEqual(remembered);

    const hidden = drawn({ fogHidden: true });
    expect(hidden.lights).toHaveLength(1);
    work();
    expect(drawn({ fogHidden: true }).waves).not.toEqual(hidden.waves);
  });
});

describe('CanvasRenderer mutated units (AC-UNT-013.6)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  it('draws each with the sprites of its mutations, and others with the plain ones', () => {
    const mission = noUnits();
    mission.buildings = [];
    const beast = createUnit(mission, 'tamedBeast', 'green', 24.5, 24.5);
    beast.living?.mutations.push('quickLegs', 'thickSkin');
    createUnit(mission, 'mainTank', 'blue', 22.5, 24.5);
    const drawn: SpriteKey[] = [];
    const renderer = new CanvasRenderer(fakeCanvas().canvas, fakeCanvasFactory, () => undefined, {
      draw: (_, key) => drawn.push({ ...key }),
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      box: undefined,
      selected: new Set<number>(),
    });
    const bitsOf = (type: UnitType, part: SpriteKey['part']) =>
      new Set(
        drawn.filter((key) => key.type === type && key.part === part).map((key) => key.mutations),
      );
    const bits = new Set([mutationBits(beast)]);
    expect(bitsOf('tamedBeast', 'hull')).toEqual(bits);
    // The legs show only what changes them.
    expect(bitsOf('tamedBeast', 'gear')).toEqual(
      new Set([
        mutationBits({ living: { ...(beast.living as Living), mutations: ['quickLegs'] } }),
      ]),
    );
    expect(bitsOf('tamedBeast', 'mark')).toEqual(new Set([0]));
    expect(bitsOf('mainTank', 'hull')).toEqual(new Set([0]));
  });

  /** What is drawn of one tamed beast by a renderer of its own. */
  function drawBeast(
    change: (beast: Unit) => void,
    { x = 24.5, covered = false, fogHidden = false } = {},
  ) {
    const mission = createMission({ scenario: { ...TEST_MISSION, uncovered: !covered }, seed: 1 });
    mission.units = [];
    mission.buildings = [];
    const beast = createUnit(mission, 'tamedBeast', 'green', x, 24.5);
    change(beast);
    const screen = fakeCanvas();
    const parts: SpriteKey['part'][] = [];
    const renderer = new CanvasRenderer(screen.canvas, fakeCanvasFactory, () => undefined, {
      draw: (_, key) => parts.push(key.part),
      reach: () => 0.5,
    });
    renderer.resize(160, 120, 1);
    renderer.render({
      camera,
      state: mission,
      alpha: 0,
      marks: [],
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new TurretAim(),
      box: undefined,
      selected: new Set<number>(),
      fogHidden,
    });
    return { parts, signs: screen.shapeInks.filter((ink) => ink === INTERFACE_INK.healing).length };
  }
  const heal = ({ living }: Unit) => {
    if (living) living.healing = true;
  };

  it('shows the sign of healing over an enemy in sight only (AC-UNT-013.2)', () => {
    expect(drawBeast(heal).signs).toBe(1);
    expect(drawBeast(() => undefined).signs).toBe(0);
    expect(drawBeast(heal, { covered: true }).signs).toBe(0);
    expect(drawBeast(heal, { covered: true, fogHidden: true }).signs).toBe(1);
  });

  it('draws one just off the screen whose longer legs reach in', () => {
    // The right edge is x = 28.
    const x = 28 + UNIT_MARGIN.tamedBeast + 0.2;
    expect(drawBeast(() => undefined, { x }).parts).toEqual([]);
    const long = drawBeast(({ living }) => living?.mutations.push('quickLegs'), { x });
    expect(long.parts).toContain('gear');
  });
});
