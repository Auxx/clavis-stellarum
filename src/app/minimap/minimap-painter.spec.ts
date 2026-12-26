import type { MissionEvent } from '../../game/events';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { look } from '../../game/vision';
import type { Camera } from '../render/camera';
import { DUSK_TINT } from '../render/lighting';
import { MINIMAP_INK } from '../render/palette';
import { type FakeCanvas, fakeCanvas } from '../render/testing/fake-canvas';
import { type MinimapFrame, MinimapPainter } from './minimap-painter';
import { MinimapRings } from './minimap-view';

const ROWS = Array.from({ length: 10 }, (_, y) =>
  y === 0 ? `B${'.'.repeat(39)}` : '.'.repeat(40),
);
const CAMERA: Camera = { centre: { x: 20, y: 5 }, zoom: 20, viewport: { width: 200, height: 100 } };
const ATTACK: MissionEvent = {
  type: 'underAttack',
  kind: 'unit',
  id: 1,
  unitType: 'mainTank',
  faction: 'blue',
  x: 5,
  y: 5,
};

describe('MinimapPainter', () => {
  function setUp(state = missionOn(...ROWS)) {
    const map = fakeCanvas();
    const view = fakeCanvas();
    const made: FakeCanvas[] = [];
    const painter = new MinimapPainter(map.canvas, view.canvas, 'blue', (width, height) => {
      const canvas = fakeCanvas(width, height);
      made.push(canvas);
      return canvas.canvas;
    });
    painter.resize(400, 100, 2);
    const frame: MinimapFrame = { state, camera: CAMERA, alpha: 0 };
    const rings = new MinimapRings('blue');
    /** Draws a frame, and says how often each canvas was painted for it. */
    const draw = (elapsedMs: number, hasSignal = true) => {
      const before = [map.images.length, view.clears()] as const;
      painter.draw(frame, rings, hasSignal, elapsedMs);
      return { map: map.images.length - before[0], view: view.clears() - before[1] };
    };
    return { state, map, view, made, painter, frame, rings, draw };
  }

  it('fits its canvases to the pixels of the screen', () => {
    const { map, view } = setUp();
    expect(map.canvas).toMatchObject({ width: 800, height: 200 });
    expect(view.canvas).toMatchObject({ width: 800, height: 200 });
  });

  it('draws the ground over the whole minimap with the marks on it', () => {
    const { state, map, draw } = setUp();
    createUnit(state, 'mainTank', 'blue', 5, 5);
    draw(0);
    expect(map.images[0]).toMatchObject({ x: 0, y: 0, width: 800, height: 200 });
    expect(map.order[0]).toBe('image');
    expect(map.order.at(-1)).toBe('shape');
  });

  it('lays the dusk over the ground near the dark side, as on the map', () => {
    const { state, map, draw } = setUp();
    state.map.dark = true;
    draw(0);
    expect(map.rectInks).toEqual([DUSK_TINT]);
  });

  it('draws what stands and moves at most 10 times a second', () => {
    const { draw } = setUp();
    expect(draw(16).map).toBe(1);
    expect(Array.from({ length: 5 }, () => draw(16).map)).toEqual([0, 0, 0, 0, 0]);
    expect(draw(20).map).toBe(1);
  });

  it('draws the ground at most 4 times a second', () => {
    const { state, made, draw } = setUp(coveredMissionOn(...ROWS));
    const scout = createUnit(state, 'harvester', 'blue', 5.5, 5.5);
    look(state);
    draw(0);
    expect(made[0]?.puts()).toBe(1);
    const puts = Array.from({ length: 6 }, () => {
      scout.x++;
      look(state);
      draw(100);
      return made[0]?.puts();
    });
    expect(puts).toEqual([1, 1, 2, 2, 2, 3]);
  });

  it('draws the frame of the view in every frame in which the camera moved', () => {
    const { frame, draw } = setUp();
    expect(draw(16).view).toBe(1);
    expect(draw(16).view).toBe(0);
    frame.camera = { ...CAMERA };
    expect(draw(16).view).toBe(0);
    for (const camera of [
      { ...CAMERA, centre: { x: 21, y: 5 } },
      { ...CAMERA, centre: { x: 21, y: 4 } },
      { ...CAMERA, zoom: 30 },
      { ...CAMERA, viewport: { width: 220, height: 100 } },
      { ...CAMERA, viewport: { width: 220, height: 120 } },
      { ...CAMERA, viewport: { width: 220, height: 120, top: 10 } },
    ]) {
      frame.camera = camera;
      expect(draw(1).view).toBe(1);
    }
    expect(draw(1)).toEqual({ map: 0, view: 0 });
  });

  it('moves a ring with the time of the mission, which stands still while paused', () => {
    const { state, view, frame, rings, draw } = setUp();
    draw(0);
    rings.record({ events: [ATTACK], tick: state.tick });
    expect(draw(16).view).toBe(1);
    expect(view.shapes.length).toBeGreaterThan(0);
    frame.alpha = 0.5;
    expect(draw(16).view).toBe(1);
    // Paused: neither the tick nor how far the frame is from it goes on.
    expect(draw(16).view).toBe(0);
    // Once it is over, it is taken away.
    state.tick += 120;
    rings.record({ events: [], tick: state.tick });
    view.shapes.length = 0;
    expect(draw(16).view).toBe(1);
    expect(view.shapes).toEqual([]);
    state.tick++;
    expect(draw(16).view).toBe(0);
  });

  it('moves neither the noise nor a ring with less motion (AC-RAD-002.4, AC-RAD-002.5)', () => {
    const { state, view, frame, rings, draw } = setUp();
    frame.lessMotion = true;
    expect(draw(0, false).map).toBeGreaterThan(0);
    expect(draw(1000, false).map).toBe(0);
    draw(0);
    rings.record({ events: [ATTACK], tick: state.tick });
    expect(draw(16).view).toBe(1);
    state.tick++;
    expect(draw(16).view).toBe(0);
    // Another attack shows, and the end of both.
    rings.record({ events: [ATTACK], tick: state.tick });
    expect(draw(16).view).toBe(1);
    state.tick += 120;
    rings.record({ events: [], tick: state.tick });
    view.shapes.length = 0;
    expect(draw(16).view).toBe(1);
    expect(view.shapes).toEqual([]);
  });

  it('shows all there is once debug hides the fog (AC-RAD-002.2)', () => {
    const { state, map, made, frame, draw } = setUp(coveredMissionOn(...ROWS));
    createUnit(state, 'harvester', 'blue', 2.5, 5.5);
    createUnit(state, 'mainTank', 'red', 35.5, 5.5);
    look(state);
    /** The colour in the last tile, which nobody of the player's has seen. */
    const lastTile = () => made[0]?.pixels().slice(-4);
    draw(0);
    expect(map.shapeInks).not.toContain(MINIMAP_INK.units.red);
    const covered = lastTile();
    frame.fogHidden = true;
    draw(0);
    expect(map.shapeInks).toContain(MINIMAP_INK.units.red);
    expect(lastTile()).not.toEqual(covered);
  });

  it('shows nothing but noise without a signal, and all at once when it is back', () => {
    const { state, map, view, rings, draw } = setUp();
    createUnit(state, 'mainTank', 'blue', 5, 5);
    draw(0);
    rings.record({ events: [ATTACK], tick: state.tick });
    map.order.length = 0;
    view.order.length = 0;
    expect(draw(1, false)).toMatchObject({ view: 1 });
    expect(map.order.length).toBeGreaterThan(0);
    expect(map.order.every((kind) => kind === 'image')).toBe(true);
    expect(view.order).toEqual([]);
    expect(draw(1, false)).toEqual({ map: 0, view: 0 });
    map.order.length = 0;
    expect(draw(1).view).toBe(1);
    expect(map.order).toContain('shape');
    expect(view.order).toContain('rect');
  });

  it('draws all of it again after a new size, and when debug hides the fog', () => {
    const { painter, frame, draw } = setUp();
    draw(0);
    painter.resize(300, 75, 1);
    expect(draw(0)).toEqual({ map: 1, view: 1 });
    frame.fogHidden = true;
    expect(draw(0).map).toBe(1);
    expect(draw(0).map).toBe(0);
  });

  it('fits the widest map and the highest one', () => {
    for (const [width, height] of [
      [112, 48],
      [64, 64],
    ] as const) {
      const rows = Array.from({ length: height }, (_, y) =>
        y === 0 ? `B${'.'.repeat(width - 1)}` : '.'.repeat(width),
      );
      const { state, map, painter, draw } = setUp(missionOn(...rows));
      createUnit(state, 'mainTank', 'blue', width, height);
      painter.resize(336, (336 * height) / width, 1);
      draw(0);
      expect(map.images[0]).toMatchObject({ width: 336, height: (336 * height) / width });
      const [name, x, y] = map.shapes[0]?.steps[0]?.split(' ') ?? [];
      expect([name, Number(x), Number(y)]).toEqual(['arc', 336, (336 * height) / width]);
    }
  });
});
