import { INTERFACE_INK } from './palette';
import { drawRallyMark } from './rally-marks';
import { fakeCanvas } from './testing/fake-canvas';

describe('rally marks', () => {
  // The middle of the screen is tile (24, 24), 20 pixels to a tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function draw(point: { x: number; y: number } | undefined, pixelRatio = 1) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawRallyMark(context, point, camera, pixelRatio);
    return { screen, context };
  }

  it('draws nothing without a point', () => {
    expect(draw(undefined).screen.shapes).toEqual([]);
  });

  it('draws a flag at the gathering point, dark under light (AC-BLD-003.5)', () => {
    const { screen } = draw({ x: 25, y: 23 });
    // Each stroke is drawn twice, a dark line below a light one, and the flag is filled.
    expect(screen.shapes.length).toBeGreaterThanOrEqual(2);
    // Tile (25, 23) is at (100, 40) on the screen, and the mark stands there.
    for (const shape of screen.shapes) expect(shape.transform).toEqual([1, 0, 0, 1, 100, 40]);
    expect(screen.shapes.every(({ alpha }) => alpha === 1)).toBe(true);
  });

  it('scales to the pixels of the screen', () => {
    const { screen } = draw({ x: 25, y: 23 }, 2);
    expect(screen.shapes[0]?.transform).toEqual([2, 0, 0, 2, 200, 80]);
  });

  it('is not drawn when it is far outside the screen', () => {
    expect(draw({ x: 80, y: 23 }).screen.shapes).toEqual([]);
    expect(draw({ x: 24, y: -30 }).screen.shapes).toEqual([]);
  });

  it('uses the ink of the interface', () => {
    const { context } = draw({ x: 24, y: 24 });
    expect(context.strokeStyle).toBe(INTERFACE_INK.select);
  });
});
