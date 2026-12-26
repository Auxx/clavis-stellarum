import { GestureRecogniser } from '../input/gesture-recogniser';
import {
  Camera,
  clampCamera,
  initialCamera,
  MAX_ZOOM,
  pan,
  roundZoom,
  screenToWorld,
  visibleTileRange,
  worldToScreen,
  zoomAt,
} from './camera';

const camera: Camera = {
  centre: { x: 20, y: 12 },
  zoom: 24,
  viewport: { width: 800, height: 600 },
};

describe('coordinates', () => {
  it("puts the camera's centre at the middle of the viewport", () => {
    expect(worldToScreen(camera, camera.centre)).toEqual({ x: 400, y: 300 });
    expect(screenToWorld(camera, { x: 400, y: 300 })).toEqual(camera.centre);
  });

  it('scales map distances by the zoom', () => {
    expect(worldToScreen(camera, { x: 21, y: 10 })).toEqual({ x: 424, y: 252 });
  });

  it('converts to the screen and back', () => {
    const zoomed = { ...camera, zoom: 37.3 };
    const world = { x: 3.25, y: 41.7 };
    const back = screenToWorld(zoomed, worldToScreen(zoomed, world));
    expect(back.x).toBeCloseTo(world.x);
    expect(back.y).toBeCloseTo(world.y);

    const screen = { x: 13, y: 577 };
    const again = worldToScreen(zoomed, screenToWorld(zoomed, screen));
    expect(again.x).toBeCloseTo(screen.x);
    expect(again.y).toBeCloseTo(screen.y);
  });

  it('can write into an existing point, to avoid allocating', () => {
    const out = { x: 0, y: 0 };
    expect(worldToScreen(camera, camera.centre, out)).toBe(out);
    expect(out).toEqual({ x: 400, y: 300 });
  });
});

describe('pan', () => {
  it.each([8, 24, 64])('moves the centre by screen pixels / zoom at zoom %d', (zoom) => {
    const moved = pan({ ...camera, zoom }, 96, -48);
    expect(moved.centre).toEqual({ x: 20 + 96 / zoom, y: 12 - 48 / zoom });
    expect(moved.zoom).toBe(zoom);
    expect(moved.viewport).toEqual(camera.viewport);
  });

  it('leaves the given camera as it was', () => {
    pan(camera, 100, 100);
    expect(camera.centre).toEqual({ x: 20, y: 12 });
  });
});

const map = { width: 64, height: 64 };

describe('zoomAt (AC-MAP-002.2)', () => {
  const point = { x: 650, y: 120 };

  it.each([1.5, 0.75, 100, 0.001])('keeps the map point under the pointer, factor %d', (factor) => {
    const before = screenToWorld(camera, point);
    const after = screenToWorld(zoomAt(camera, factor, point, map), point);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('multiplies the zoom by the factor', () => {
    expect(zoomAt(camera, 1.5, point, map).zoom).toBe(36);
  });

  it('stops zooming in at the maximum', () => {
    expect(MAX_ZOOM).toBe(64);
    expect(zoomAt(camera, 100, point, map).zoom).toBe(64);
  });

  it('stops zooming out when the whole map fits', () => {
    // 600 px of height for 64 tiles; the width would allow more.
    expect(zoomAt(camera, 0.001, point, map).zoom).toBe(600 / 64);
    const portrait = { ...camera, viewport: { width: 400, height: 800 } };
    expect(zoomAt(portrait, 0.001, point, map).zoom).toBe(400 / 64);
  });

  it('never goes past the maximum, even if the whole map would fit closer', () => {
    expect(zoomAt(camera, 0.5, point, { width: 4, height: 4 }).zoom).toBe(64);
  });
});

describe('roundZoom', () => {
  it.each([1, 1.1, 1.5, 2.625, 3])('makes 16 tiles a whole number of pixels, ratio %d', (ratio) => {
    const zoom = 37.3137;
    const rounded = roundZoom({ ...camera, zoom }, ratio);
    const pixels = rounded.zoom * 16 * ratio;
    expect(pixels).toBeCloseTo(Math.round(pixels), 9);
    // Too little to see: less than a pixel across half a map.
    expect(Math.abs(rounded.zoom - zoom)).toBeLessThanOrEqual(1 / 32);
    expect(rounded.centre).toEqual(camera.centre);
  });

  it.each([0.9, 1.7, 2.2])('never rounds up past the closest zoom, ratio %d', (ratio) => {
    const { zoom } = clampCamera(roundZoom({ ...camera, zoom: MAX_ZOOM }, ratio), map);
    const pixels = zoom * 16 * ratio;
    expect(pixels).toBeCloseTo(Math.round(pixels), 9);
    expect(zoom).toBeGreaterThan(MAX_ZOOM - 1 / 8);
  });

  it('leaves a round zoom alone', () => {
    expect(roundZoom({ ...camera, zoom: 40 }, 2.625).zoom).toBe(40);
  });
});

describe('clampCamera (AC-MAP-002.3)', () => {
  /** The view's edges in map coordinates. */
  function edges(view: Camera) {
    const min = screenToWorld(view, { x: 0, y: 0 });
    const max = screenToWorld(view, { x: view.viewport.width, y: view.viewport.height });
    return { left: min.x, top: min.y, right: max.x, bottom: max.y };
  }

  it('lets the lower edge of the map come up to what hides the bottom (D-50.12)', () => {
    const viewport = { width: 400, height: 800, top: 40, hidden: 200 };
    const at = (y: number) =>
      clampCamera({ centre: { x: 50, y }, zoom: 40, viewport }, { width: 100, height: 100 }).centre
        .y;
    // The upper edge is under the bar, 360 pixels above the middle, and the lower one 200 below it.
    expect(at(0)).toBeCloseTo(360 / 40);
    expect(at(100)).toBeCloseTo(100 - 200 / 40);
    expect(at(50)).toBe(50);
  });

  it('lets the edge of the map come down to a bar that covers the top (D-35.6)', () => {
    const viewport = { ...camera.viewport, top: 48 };
    const up = clampCamera({ ...camera, viewport, centre: { x: 20, y: -100 } }, map);
    expect(worldToScreen(up, { x: 0, y: 0 }).y).toBeCloseTo(48);
    const down = clampCamera({ ...camera, viewport, centre: { x: 20, y: 1000 } }, map);
    expect(worldToScreen(down, { x: 0, y: map.height }).y).toBeCloseTo(600);
    // Zoomed out as far as it goes, the whole map fits below the bar.
    const far = clampCamera({ ...camera, viewport, zoom: 0.01 }, map);
    expect(worldToScreen(far, { x: 0, y: 0 }).y).toBeGreaterThanOrEqual(48 - 1e-9);
    expect(worldToScreen(far, { x: 0, y: map.height }).y).toBeLessThanOrEqual(600 + 1e-9);
  });

  function expectOnMap(view: Camera) {
    const { left, top, right, bottom } = edges(view);
    expect(left).toBeGreaterThanOrEqual(-1e-9);
    expect(top).toBeGreaterThanOrEqual(-1e-9);
    expect(right).toBeLessThanOrEqual(map.width + 1e-9);
    expect(bottom).toBeLessThanOrEqual(map.height + 1e-9);
  }

  it.each([
    [-10000, 0],
    [10000, 0],
    [0, -10000],
    [0, 10000],
    [-10000, -10000],
    [10000, 10000],
  ])('stops at the edges after panning by %d, %d', (dx, dy) => {
    expectOnMap(clampCamera(pan(camera, dx, dy), map));
  });

  it('reaches the edges exactly', () => {
    expect(edges(clampCamera(pan(camera, -10000, -10000), map))).toMatchObject({
      left: 0,
      top: 0,
    });
    expect(edges(clampCamera(pan(camera, 10000, 10000), map))).toMatchObject({
      right: 64,
      bottom: 64,
    });
  });

  it('stays on the map after zooming out next to a corner', () => {
    const corner = clampCamera(pan(camera, -10000, -10000), map);
    expectOnMap(clampCamera(zoomAt(corner, 0.6, { x: 800, y: 600 }, map), map));
  });

  it('leaves a view that is already on the map alone', () => {
    const inside = { ...camera, centre: { x: 20, y: 30 } };
    expect(clampCamera(inside, map)).toEqual(inside);
  });

  it('centres a map narrower than the view, and clamps the other axis', () => {
    // 64 tiles at 10 px are 640 px: less than the 800 px width, more than the height.
    const view = clampCamera({ ...camera, centre: { x: 0, y: 0 }, zoom: 10 }, map);
    expect(view.centre).toEqual({ x: 32, y: 30 });
  });

  it('centres a map shorter than the view', () => {
    const portrait = { centre: { x: 0, y: 99 }, zoom: 10, viewport: { width: 400, height: 800 } };
    expect(clampCamera(portrait, map).centre).toEqual({ x: 20, y: 32 });
  });

  it('brings the zoom back within its limits, such as after a resize', () => {
    const grown = { ...camera, zoom: 10, viewport: { width: 1280, height: 960 } };
    expect(clampCamera(grown, map).zoom).toBe(15);
    expect(clampCamera({ ...camera, zoom: 500 }, map).zoom).toBe(64);
  });
});

describe('initialCamera (AC-MAP-002.4, NF-1.4)', () => {
  const centre = { x: 5.5, y: 30.5 };
  const start = (width: number, height: number) => initialCamera({ width, height }, centre);

  it('centres on the given position', () => {
    const view = start(1920, 1080);
    expect(view.centre).toEqual(centre);
    expect(view.viewport).toEqual({ width: 1920, height: 1080 });
  });

  it("keeps its own copy of the caller's position and viewport", () => {
    const position = { ...centre };
    const viewport = { width: 1920, height: 1080 };
    const view = initialCamera(viewport, position);
    position.x = 0;
    viewport.width = 0;
    expect(view.centre).toEqual(centre);
    expect(view.viewport).toEqual({ width: 1920, height: 1080 });
  });

  it('starts desktops at 44, and phones, held either way, at 40', () => {
    expect(start(1920, 1080).zoom).toBe(44);
    expect(start(412, 915).zoom).toBe(40);
    expect(start(915, 412).zoom).toBe(40);
  });

  it('counts a shorter side of 600 pixels or more as a desktop', () => {
    expect(start(599, 900).zoom).toBe(40);
    expect(start(600, 900).zoom).toBe(44);
  });

  it('starts a desktop three notches of the wheel closer than 24 (D-9.22)', () => {
    const wheel = new GestureRecogniser();
    const point = { x: 960, y: 540 };
    let view: Camera = { ...start(1920, 1080), zoom: 24 };
    for (let notch = 0; notch < 3; notch++) {
      const [intent] = wheel.wheel({ ...point, deltaY: -100, deltaMode: 0, ctrlKey: false });
      if (intent?.type !== 'zoom') throw new Error('Expected a zoom');
      view = zoomAt(view, intent.factor, point, map);
    }
    expect(Math.abs(view.zoom - start(1920, 1080).zoom)).toBeLessThan(1);
  });
});

describe('visibleTileRange', () => {
  // 10 x 5 tiles on screen, from 20 to 30 and from 10 to 15.
  const view = { centre: { x: 25, y: 12.5 }, zoom: 20, viewport: { width: 200, height: 100 } };

  it('returns the tiles on screen plus a margin of one', () => {
    // Tiles 20 to 29 and 10 to 14 are on screen.
    expect(visibleTileRange(view, map)).toEqual({ minX: 19, minY: 9, maxX: 30, maxY: 15 });
  });

  it('includes tiles that are only partly on screen', () => {
    const shifted = { ...view, centre: { x: 25.5, y: 12.75 } };
    expect(visibleTileRange(shifted, map)).toEqual({ minX: 19, minY: 9, maxX: 31, maxY: 16 });
  });

  it('is clipped to the map', () => {
    const topLeft = { ...view, centre: { x: 5, y: 2.5 } };
    expect(visibleTileRange(topLeft, map)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 5 });
    const bottomRight = { ...view, centre: { x: 59, y: 61.5 } };
    expect(visibleTileRange(bottomRight, map)).toEqual({ minX: 53, minY: 58, maxX: 63, maxY: 63 });
  });

  it('covers the whole map when the map is smaller than the view', () => {
    const small = { width: 8, height: 4 };
    expect(visibleTileRange(clampCamera(view, small), small)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 7,
      maxY: 3,
    });
  });

  it('can write into an existing range, to avoid allocating', () => {
    const out = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    expect(visibleTileRange(view, map, out)).toBe(out);
    expect(out.maxX).toBe(30);
  });
});
