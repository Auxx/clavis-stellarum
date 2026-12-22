import { INTERFACE_INK } from './palette';
import { drawFootprintOverlay, type FootprintOverlay } from './footprint-overlay';
import { fakeCanvas } from './testing/fake-canvas';

describe('footprint overlay', () => {
  // The middle of the screen is tile (24, 24), 20 pixels to a tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function draw(overlay: FootprintOverlay, pixelRatio = 1) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawFootprintOverlay(context, overlay, camera, pixelRatio);
    return screen;
  }

  it('fills each tile, in one colour for allowed and another for blocked', () => {
    const { rects, rectInks } = draw({
      area: undefined,
      tiles: [
        { x: 24, y: 24, allowed: true },
        { x: 25, y: 24, allowed: false },
      ],
    });
    // The middle of the screen is at (80, 60), so tile (24, 24) starts there.
    expect(rects[0]).toMatchObject({ x: 80, y: 60, width: 20, height: 20 });
    expect(rects[1]).toMatchObject({ x: 100, y: 60, width: 20, height: 20 });
    expect(rectInks[0]).toBe(INTERFACE_INK.allowed);
    expect(rectInks[1]).toBe(INTERFACE_INK.blocked);
  });

  it('marks a blocked tile with a cross, so that it does not rely on colour alone', () => {
    const allowed = draw({ area: undefined, tiles: [{ x: 24, y: 24, allowed: true }] });
    expect(allowed.shapes).toEqual([]);
    const blocked = draw({ area: undefined, tiles: [{ x: 24, y: 24, allowed: false }] });
    expect(blocked.shapes.length).toBeGreaterThan(0);
    const steps = blocked.shapes.flatMap((shape) => shape.steps).join(' ');
    // Both diagonals, inside the tile that spans 80 to 100 and 60 to 80.
    expect(steps).toMatch(/moveTo 8\d 6\d/);
    expect(steps).toMatch(/lineTo 9\d 7\d/);
  });

  it('outlines the area where construction is allowed, under the tiles', () => {
    const { rects, order } = draw({
      area: { x: 22, y: 22, width: 5, height: 4 },
      tiles: [{ x: 24, y: 24, allowed: true }],
    });
    expect(rects).toHaveLength(3);
    // Filled and outlined, and then the tile on top.
    expect(rects[0]).toMatchObject({ x: 40, y: 20, width: 100, height: 80 });
    expect(rects[1]).toMatchObject({ x: 40, y: 20, width: 100, height: 80 });
    expect(rects[2]).toMatchObject({ x: 80, y: 60, width: 20, height: 20 });
    expect(order).toEqual(['rect', 'rect', 'rect']);
  });

  it('draws in device pixels', () => {
    const { rects } = draw({ area: undefined, tiles: [{ x: 24, y: 24, allowed: true }] }, 2);
    expect(rects[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
    expect(rects[0]).toMatchObject({ x: 80, y: 60 });
  });

  it('draws nothing for an empty overlay', () => {
    const { order } = draw({ area: undefined, tiles: [] });
    expect(order).toEqual([]);
  });
});
