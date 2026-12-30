import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit } from '../../game/units/unit';
import { look } from '../../game/vision';
import { GroundMarks, TYRE_OPACITY } from './ground-marks';
import { type FakeCanvas, fakeCanvas } from './testing/fake-canvas';
import { FADE_TICKS, FORGET_FRAMES, TyreLayer } from './tyre-layer';
import { UnitMotion } from './unit-motion';

/** A tank that can drive, and a layer drawn on a screen that shows x and y from 16 to 32. */
function setUp(x = 20) {
  const state = createMission({ scenario: { ...TEST_MISSION, uncovered: true }, seed: 1 });
  state.units = [];
  state.buildings = [];
  const tank = createUnit(state, 'mainTank', 'blue', x, 20);
  const motion = new UnitMotion();
  const marks = new GroundMarks();
  const chunks: FakeCanvas[] = [];
  const layer = new TyreLayer((width, height) => {
    const chunk = fakeCanvas(width, height);
    chunks.push(chunk);
    return chunk.canvas;
  });
  const camera = { centre: { x: 24, y: 24 }, zoom: 32, viewport: { width: 512, height: 512 } };
  const step = (dx: number) => {
    state.tick++;
    tank.prevX = tank.x;
    tank.x += dx;
    look(state);
    motion.record(state.units);
    marks.record(state, motion, 'blue');
  };
  const draw = (pixelRatio = 1) => {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    layer.draw(context, marks, state.tick, state.map, camera, pixelRatio);
    return screen.images;
  };
  const prints = () => chunks.reduce((sum, { rects }) => sum + rects.length, 0);
  return { marks, chunks, camera, step, draw, prints };
}

describe('TyreLayer (AC-APP-005.6)', () => {
  it('needs no canvas without marks', () => {
    const { draw, chunks } = setUp();
    expect(draw()).toEqual([]);
    expect(chunks).toEqual([]);
  });

  it('draws each mark once, however many frames show it', () => {
    const { marks, draw, step, prints } = setUp();
    for (let i = 0; i < 20; i++) {
      step(0.1);
      draw();
      draw();
    }
    expect(marks.tyres.length).toBeGreaterThan(5);
    expect(prints()).toBe(marks.tyres.length * 2);
    // In the one chunk that they are in, which covers the tiles from 16 to 24.
    expect(draw()).toMatchObject([{ x: 0, y: 0, width: 256, height: 256 }]);
  });

  it('draws a mark in every chunk that it reaches into', () => {
    const { marks, draw, step, chunks } = setUp(23.8);
    for (let i = 0; i < 2; i++) step(0.1);
    expect(marks.tyres).toHaveLength(1);
    draw();
    expect(chunks.map(({ rects }) => rects.length)).toEqual([2, 2]);
  });

  it('draws a chunk anew when its marks fade, not in every tick, and drops it when all are gone', () => {
    const { marks, draw, step, chunks } = setUp();
    for (let i = 0; i < 20; i++) step(0.1);
    draw();
    const [chunk] = chunks;
    let clears = 0;
    let lastClear = -Infinity;
    for (let tick = 0; marks.tyres.length > 0; tick++) {
      step(0);
      draw();
      if (chunk?.clears() === clears) continue;
      clears++;
      expect(tick - lastClear).toBeGreaterThanOrEqual(FADE_TICKS);
      lastClear = tick;
    }
    expect(clears).toBeGreaterThan(4);
    expect(chunk?.rects.at(-1)?.alpha).toBeLessThan(TYRE_OPACITY / 2);
    for (let i = 0; i < FADE_TICKS; i++) step(0);
    expect(draw()).toEqual([]);
    expect(chunk?.canvas.width).toBe(0);
  });

  it('draws all anew at another zoom level, with a limit to its pixels', () => {
    const { draw, step, chunks, camera } = setUp();
    for (let i = 0; i < 4; i++) step(0.1);
    draw();
    camera.zoom = 120;
    camera.centre = { x: 20, y: 20 };
    draw(3);
    expect(chunks.map(({ canvas }) => canvas.width)).toEqual([0, 8 * 96]);
    expect(chunks[1]?.rects).toEqual(expect.arrayContaining([expect.anything()]));
  });

  it('forgets a chunk that was off the screen for long, and draws it again when it is back', () => {
    const { draw, step, chunks, camera } = setUp();
    for (let i = 0; i < 4; i++) step(0.1);
    draw();
    camera.centre = { x: 48, y: 48 };
    for (let i = 0; i < FORGET_FRAMES; i++) draw();
    expect(chunks[0]?.canvas.width).toBe(0);
    camera.centre = { x: 24, y: 24 };
    expect(draw()).toHaveLength(1);
    expect(chunks[1]?.rects).toHaveLength(chunks[0]?.rects.length ?? 0);
  });
});
