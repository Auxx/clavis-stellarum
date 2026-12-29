import { loadMap } from '../../game/map/load-map';
import { type MapData, tileIndex, TileKind } from '../../game/map/map-data';
import { VALUES } from '../../game/values';
import { type Camera, roundZoom, type TileRange } from './camera';
import { MAX_CACHED_PIXELS, SETTLE_FRAMES, TerrainCache } from './terrain-cache';
import { fakeCanvas, fakeCanvasFactory } from './testing/fake-canvas';

/** Takes substrate from a tile until this share is left. */
function deplete(map: MapData, x: number, y: number, share: number): void {
  map.substrate[tileIndex(map, x, y)] = share * VALUES.economy.substratePerFieldTile;
  if (share === 0) map.tiles[tileIndex(map, x, y)] = TileKind.Ground;
}

/** 64 by 64 tiles, with full substrate tiles at the places given. */
function fieldMap(...places: [x: number, y: number][]): MapData {
  const map = emptyMap(64, 64);
  for (const [x, y] of places) {
    map.tiles[tileIndex(map, x, y)] = TileKind.Substrate;
    deplete(map, x, y, 1);
  }
  return map;
}

function emptyMap(width: number, height: number): MapData {
  const rows = Array.from({ length: height }, () => '.'.repeat(width));
  rows[0] = 'BR' + '.'.repeat(width - 2);
  return loadMap({ name: 'Empty', rows }, 0);
}

/** A cache on a fake screen, with the chunks it has drawn so far. */
function setUp(map = emptyMap(64, 64)) {
  const drawn: { x: number; y: number; width: number; height: number }[] = [];
  const cache = new TerrainCache(fakeCanvasFactory, (context, _map, range: TileRange) => {
    void context;
    drawn.push({
      x: range.minX,
      y: range.minY,
      width: range.maxX - range.minX + 1,
      height: range.maxY - range.minY + 1,
    });
  });
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  return {
    drawn,
    images: screen.images,
    frame(camera: Camera, pixelRatio = 1) {
      drawn.length = 0;
      screen.images.length = 0;
      cache.draw(context, map, camera, pixelRatio);
    },
  };
}

/** Looks at one chunk from the middle, from 4 tiles inside its edges. */
function lookAt(chunkX: number, chunkY: number, zoom = 20): Camera {
  return {
    centre: { x: chunkX * 16 + 8, y: chunkY * 16 + 8 },
    zoom,
    viewport: { width: 8 * zoom, height: 8 * zoom },
  };
}

describe('TerrainCache', () => {
  it('draws only the visible chunks, of 16 x 16 tiles', () => {
    const { frame, drawn } = setUp();
    frame(lookAt(1, 2));
    expect(drawn).toEqual([{ x: 16, y: 32, width: 16, height: 16 }]);
  });

  it('reuses chunks, and draws new ones when they come into view', () => {
    const { frame, drawn } = setUp();
    frame(lookAt(0, 0));
    frame(lookAt(0, 0));
    expect(drawn).toEqual([]);
    frame(lookAt(1, 0));
    expect(drawn).toEqual([{ x: 16, y: 0, width: 16, height: 16 }]);
    frame(lookAt(0, 0));
    expect(drawn).toEqual([]);
  });

  it('cuts chunks off at the edge of the map', () => {
    const { frame, drawn } = setUp(emptyMap(20, 18));
    frame({ centre: { x: 10, y: 9 }, zoom: 10, viewport: { width: 200, height: 180 } });
    expect(drawn).toEqual([
      { x: 0, y: 0, width: 16, height: 16 },
      { x: 16, y: 0, width: 4, height: 16 },
      { x: 0, y: 16, width: 16, height: 2 },
      { x: 16, y: 16, width: 4, height: 2 },
    ]);
  });

  it('puts chunks where the camera shows them, in device pixels', () => {
    const { frame, images } = setUp();
    frame(lookAt(1, 2, 20), 2);
    // The chunk starts 4 tiles before the screen does.
    expect(images).toMatchObject([{ x: -160, y: -160, width: 640, height: 640 }]);
    expect(images[0]?.source).toMatchObject({ width: 640, height: 640 });
  });

  it('leaves no gaps between chunks and starts them on whole pixels', () => {
    const { frame, images } = setUp();
    frame(
      { centre: { x: 32.13, y: 31.7 }, zoom: 13.37, viewport: { width: 700, height: 100 } },
      1.5,
    );
    const row = images.filter((image) => image.y === images[0]?.y);
    expect(row.length).toBe(4);
    row.forEach((image, i) => {
      expect(Number.isInteger(image.x) && Number.isInteger(image.width)).toBe(true);
      const next = row[i + 1];
      if (next) expect(next.x).toBe(image.x + image.width);
    });
  });

  it.each([1, 1.5, 2.625])(
    'never stretches a chunk at a rounded zoom, so that it does not shimmer, ratio %d',
    (ratio) => {
      const { frame, images } = setUp();
      const viewport = { width: 500, height: 300 };
      for (let i = 0; i < 50; i++) {
        const centre = { x: 30 + i * 0.0137, y: 30 + i * 0.0071 };
        frame(roundZoom({ centre, zoom: 23.456, viewport }, ratio), ratio);
        for (const { width, height, source } of images) {
          expect(source).toMatchObject({ width, height });
        }
      }
    },
  );

  it('scales chunks during a zoom and redraws them once it settles', () => {
    const { frame, drawn, images } = setUp();
    frame(lookAt(1, 1, 20));
    for (const zoom of [22, 25, 29, 34, 40, 43, 46, 48, 49, 50]) {
      frame(lookAt(1, 1, zoom));
      expect(drawn).toEqual([]);
      expect(images).toMatchObject([{ width: 16 * zoom, source: { width: 320 } }]);
    }
    for (let i = 1; i < SETTLE_FRAMES; i++) {
      frame(lookAt(1, 1, 50));
      expect(drawn).toEqual([]);
    }
    frame(lookAt(1, 1, 50));
    expect(drawn).toHaveLength(1);
    expect(images).toMatchObject([{ width: 800, source: { width: 800 } }]);
    frame(lookAt(1, 1, 50));
    expect(drawn).toEqual([]);
  });

  it('redraws one chunk per frame after a zoom, so that no frame takes long', () => {
    const { frame, drawn } = setUp();
    const whole = (zoom: number): Camera => ({
      centre: { x: 32, y: 32 },
      zoom,
      viewport: { width: 640, height: 640 },
    });
    frame(whole(10));
    expect(drawn).toHaveLength(16);
    let redrawn = 0;
    for (let i = 0; i < SETTLE_FRAMES + 20; i++) {
      frame(whole(11));
      expect(drawn.length).toBeLessThanOrEqual(1);
      redrawn += drawn.length;
    }
    expect(redrawn).toBe(16);
  });

  it('forgets the chunks used longest ago when they take up too much memory', () => {
    const { frame, drawn } = setUp();
    // Zoomed in as far as chunks are drawn sharply, each takes 2048 x 2048 pixels.
    const fits = Math.floor(MAX_CACHED_PIXELS / 2048 ** 2);
    const at = (i: number) => lookAt(i % 4, Math.floor(i / 4), 64);
    for (let i = 0; i < fits; i++) frame(at(i), 2);
    frame(at(0), 2);
    expect(drawn).toEqual([]);
    frame(at(fits), 2);
    frame(at(0), 2);
    expect(drawn).toEqual([]);
    frame(at(1), 2);
    expect(drawn).toHaveLength(1);
  });

  it('keeps every chunk that is on screen, however much memory they take', () => {
    const { frame, drawn } = setUp();
    const whole: Camera = {
      centre: { x: 32, y: 32 },
      zoom: 64,
      viewport: { width: 4096, height: 4096 },
    };
    frame(whole, 2);
    expect(drawn.length * 2048 ** 2).toBeGreaterThan(MAX_CACHED_PIXELS);
    frame(whole, 2);
    expect(drawn).toEqual([]);
  });

  describe('while substrate is gathered (AC-ECO-002.3)', () => {
    /** Draws frames with nothing changing, and returns how often a chunk was drawn. */
    function settle({ frame, drawn }: ReturnType<typeof setUp>, camera: Camera): number {
      let count = 0;
      for (let i = 0; i < SETTLE_FRAMES + 4; i++) {
        frame(camera);
        count += drawn.length;
      }
      return count;
    }

    it('redraws the chunk of a tile only when its amount crosses a step', () => {
      const map = fieldMap([8, 8]);
      const view = setUp(map);
      settle(view, lookAt(0, 0));
      deplete(map, 8, 8, 0.99);
      expect(settle(view, lookAt(0, 0))).toBe(0);
      for (const share of [0.74, 0.5, 0.2, 0]) {
        deplete(map, 8, 8, share);
        expect(settle(view, lookAt(0, 0)), `${share}`).toBe(1);
      }
    });

    it('redraws the chunks that the tile reaches into, up to 2 tiles away, one per frame', () => {
      const map = fieldMap([17, 13], [18, 40]);
      const whole = { ...lookAt(1, 1, 10), viewport: { width: 640, height: 640 } };
      const view = setUp(map);
      settle(view, whole);
      deplete(map, 17, 13, 0.5);
      expect(settle(view, whole)).toBe(2);
      deplete(map, 17, 13, 0);
      view.frame(whole);
      expect(view.drawn).toHaveLength(1);
      expect(settle(view, whole)).toBe(1);
      deplete(map, 18, 40, 0);
      expect(settle(view, whole)).toBe(1);
    });

    it('reaches into four chunks from a corner', () => {
      const map = fieldMap([16, 16]);
      const whole = { ...lookAt(1, 1, 10), viewport: { width: 640, height: 640 } };
      const view = setUp(map);
      settle(view, whole);
      deplete(map, 16, 16, 0);
      expect(settle(view, whole)).toBe(4);
    });

    it('redraws a chunk that was off the screen when it comes back', () => {
      const map = fieldMap([8, 8]);
      const view = setUp(map);
      settle(view, lookAt(0, 0));
      settle(view, lookAt(2, 2));
      deplete(map, 8, 8, 0);
      expect(settle(view, lookAt(2, 2))).toBe(0);
      expect(settle(view, lookAt(0, 0))).toBe(1);
    });
  });

  it('redraws the fuel deposit only when it shrinks by a step (AC-BLD-010.5)', () => {
    const { fuel } = VALUES.fuelDeposit;
    const map = emptyMap(64, 64);
    // In one chunk, but it reaches into the one below.
    for (const y of [13, 14, 15]) map.tiles[tileIndex(map, 8, y)] = TileKind.FuelDeposit;
    map.fuelLeft = fuel;
    const view = setUp(map);
    const whole = { ...lookAt(1, 1, 10), viewport: { width: 640, height: 640 } };
    const settle = () => {
      let count = 0;
      for (let i = 0; i < SETTLE_FRAMES + 4; i++) {
        view.frame(whole);
        count += view.drawn.length;
      }
      return count;
    };
    settle();
    map.fuelLeft = fuel * 0.95;
    expect(settle()).toBe(0);
    for (const share of [0.85, 0.5, 0]) {
      map.fuelLeft = fuel * share;
      expect(settle(), `${share}`).toBe(2);
    }
  });

  it('limits the size of a chunk on very sharp screens', () => {
    const { frame, images } = setUp();
    frame(lookAt(1, 1, 64), 3);
    expect(images).toMatchObject([{ width: 3072, source: { width: 2048, height: 2048 } }]);
  });
});
