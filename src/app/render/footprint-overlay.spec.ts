import { INTERFACE_INK } from './palette';
import { drawFootprintOverlay, type FootprintOverlay } from './footprint-overlay';
import { fakeCanvas } from './testing/fake-canvas';

describe('footprint overlay', () => {
  // The middle of the screen is tile (24, 24), 20 pixels to a tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function draw(overlay: FootprintOverlay, pixelRatio = 1, zoom = camera.zoom) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawFootprintOverlay(context, overlay, { ...camera, zoom }, pixelRatio);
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
    // Only the border.
    expect(allowed.shapes).toHaveLength(1);
    const blocked = draw({ area: undefined, tiles: [{ x: 24, y: 24, allowed: false }] });
    expect(blocked.shapes).toHaveLength(2);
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
    // The border of the tile comes last.
    expect(order).toEqual(['rect', 'rect', 'rect', 'shape']);
  });

  it('has a border round all its tiles, green only if every one is allowed (D-22.10)', () => {
    const tiles = (allowed: boolean) => [
      { x: 24, y: 24, allowed: true },
      { x: 25, y: 24, allowed },
    ];
    const free = draw({ area: undefined, tiles: tiles(true) });
    // Two tiles from (80, 60) to (120, 80), with half of the 2 pixels on each side of the line.
    expect(free.shapes.map(({ steps }) => steps)).toEqual([['roundRect 79 59 42 22 3']]);
    expect(free.shapeInks).toEqual([INTERFACE_INK.allowedEdge]);
    const refused = draw({ area: undefined, tiles: tiles(false) });
    expect(refused.shapes.at(-1)?.steps).toEqual(['roundRect 79 59 42 22 3']);
    expect(refused.shapeInks.at(-1)).toBe(INTERFACE_INK.blockedEdge);
  });

  it('has a green border round a line that only leaves tiles out, which have a cross (AC-BLD-006.2)', () => {
    const { shapes, shapeInks } = draw({
      area: undefined,
      leavesOut: true,
      tiles: [
        { x: 24, y: 24, allowed: true },
        { x: 25, y: 24, allowed: false },
      ],
    });
    expect(shapes).toHaveLength(2);
    expect(shapeInks).toEqual([INTERFACE_INK.blockedCross, INTERFACE_INK.allowedEdge]);
  });

  it('has a border round each tile that is a place of its own, green or red (AC-UNT-011.2)', () => {
    const { shapes, shapeInks } = draw({
      area: undefined,
      apart: true,
      tiles: [
        { x: 24, y: 24, allowed: true },
        { x: 26, y: 24, allowed: false },
      ],
    });
    // The cross, and then the two borders.
    expect(shapes.slice(1).map(({ steps }) => steps)).toEqual([
      ['roundRect 79 59 22 22 3'],
      ['roundRect 119 59 22 22 3'],
    ]);
    expect(shapeInks.slice(1)).toEqual([INTERFACE_INK.allowedEdge, INTERFACE_INK.blockedEdge]);
  });

  it('fills the ground where the building can go, under its own tiles (AC-BLD-002.13)', () => {
    const { rects, rectInks } = draw({
      area: undefined,
      ground: [
        { x: 24, y: 24 },
        { x: 25, y: 24 },
      ],
      tiles: [{ x: 24, y: 24, allowed: true }],
    });
    expect(rects[0]).toMatchObject({ x: 80, y: 60, width: 20, height: 20 });
    expect(rects[1]).toMatchObject({ x: 100, y: 60, width: 20, height: 20 });
    expect(rectInks).toEqual([INTERFACE_INK.ground, INTERFACE_INK.ground, INTERFACE_INK.allowed]);
  });

  it('leaves no lines between the tiles of the ground at any zoom', () => {
    const pixelRatio = 1.5;
    const across = [24, 25, 26, 27].map((x) => ({ x, y: 24 }));
    const down = [24, 25, 26, 27].map((y) => ({ x: 24, y }));
    const edges = (ground: typeof across, side: 'x' | 'y', size: 'width' | 'height') =>
      draw({ area: undefined, ground, tiles: [] }, pixelRatio, 17.3).rects.map((rect) => ({
        start: rect[side] * pixelRatio,
        end: (rect[side] + rect[size]) * pixelRatio,
      }));
    for (const tiles of [edges(across, 'x', 'width'), edges(down, 'y', 'height')]) {
      expect(tiles).toHaveLength(4);
      tiles.forEach(({ start, end }, i) => {
        expect(start).toBeCloseTo(Math.round(start));
        expect(end).toBeCloseTo(Math.round(end));
        const next = tiles[i + 1];
        if (next) expect(next.start).toBeCloseTo(end);
      });
    }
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
