import type { SpriteKey } from './sprite-cache';
import { levelFor, SpriteCache } from './sprite-cache';
import { fakeCanvas } from './testing/fake-canvas';

function setUp() {
  const drawn: { key: SpriteKey; width: number; height: number }[] = [];
  const canvases: ReturnType<typeof fakeCanvas>[] = [];
  const cache = new SpriteCache(
    (width, height) => {
      const made = fakeCanvas(width, height);
      canvases.push(made);
      return made.canvas;
    },
    {
      reach: () => 0.5,
      draw: (context, key) => {
        const { canvas } = context;
        drawn.push({ key: { ...key }, width: canvas.width, height: canvas.height });
      },
    },
  );
  return { cache, drawn, canvases };
}

describe('SpriteCache', () => {
  it('draws a sprite once and reuses it', () => {
    const { cache, drawn } = setUp();
    const first = cache.get(100, 'mainTank', 'blue', 0, 'hull', 'body');
    const second = cache.get(100, 'mainTank', 'blue', 0, 'hull', 'body');
    expect(second).toBe(first);
    expect(drawn).toHaveLength(1);
  });

  it('draws one per unit type, faction, soldiers shown, part and layer', () => {
    const { cache, drawn } = setUp();
    const sprites = new Set<unknown>();
    for (const type of ['rifleInfantry', 'mainTank'] as const) {
      for (const faction of ['blue', 'red'] as const) {
        for (const soldiers of [1, 4]) {
          for (const part of ['hull', 'gun', 'turret'] as const) {
            for (const layer of ['shadow', 'shade', 'body', 'top'] as const) {
              sprites.add(cache.get(100, type, faction, soldiers, part, layer));
            }
          }
        }
      }
    }
    expect(sprites.size).toBe(2 * 2 * 2 * 3 * 4);
    expect(drawn).toHaveLength(2 * 2 * 2 * 3 * 4);
    expect(drawn.map(({ key }) => JSON.stringify(key))).toContain(
      JSON.stringify({
        type: 'rifleInfantry',
        faction: 'red',
        soldiers: 4,
        part: 'turret',
        layer: 'top',
        frame: 0,
        mutations: 0,
      }),
    );
  });

  it('draws one for each set of mutations', () => {
    const { cache, drawn } = setUp();
    const sprites = [0, 1, 2, 3, 0, 1].map((mutations) =>
      cache.get(100, 'tamedBeast', 'green', 0, 'hull', 'body', 0, mutations),
    );
    expect(new Set(sprites).size).toBe(4);
    expect(drawn.map(({ key }) => key.mutations)).toEqual([0, 1, 2, 3]);
    expect(cache.get(100, 'tamedBeast', 'green', 0, 'hull', 'body')).toBe(sprites[0]);
    // Nor do they get in the way of frames or layers.
    cache.get(100, 'tamedBeast', 'green', 0, 'hull', 'top', 0, 1);
    cache.get(100, 'tamedBeast', 'green', 0, 'hull', 'body', 1, 0);
    expect(drawn).toHaveLength(6);
  });

  it('draws each frame once per zoom level, and what has no frames once', () => {
    const { cache, drawn } = setUp();
    const frames = [0, 1, 2, 0, 1, 2].map((frame) =>
      cache.get(100, 'mainTank', 'blue', 0, 'gear', 'shade', frame),
    );
    expect(new Set(frames).size).toBe(3);
    expect(drawn.map(({ key }) => key.frame)).toEqual([0, 1, 2]);

    // No frame is the first one, and doesn't get in the way of another part.
    const hull = cache.get(100, 'mainTank', 'blue', 0, 'hull', 'shade');
    expect(cache.get(100, 'mainTank', 'blue', 0, 'hull', 'shade', 0)).toBe(hull);
    expect(frames).not.toContain(hull);
    expect(drawn).toHaveLength(4);

    cache.get(150, 'mainTank', 'blue', 0, 'gear', 'shade', 1);
    cache.get(150, 'mainTank', 'blue', 0, 'gear', 'shade', 1);
    expect(drawn).toHaveLength(5);
  });

  it('makes a canvas that holds the sprite at the zoom level', () => {
    const { cache, drawn } = setUp();
    const canvas = cache.get(100, 'harvester', 'red', 0, 'hull', 'body');
    // A reach of half a tile each way is one tile across.
    expect([canvas.width, canvas.height]).toEqual([100, 100]);
    expect(drawn[0]).toMatchObject({ width: 100, height: 100 });
  });

  it('drops the old sprites when the zoom level changes', () => {
    const { cache, drawn, canvases } = setUp();
    const old = cache.get(100, 'mainTank', 'blue', 0, 'hull', 'body');
    cache.get(100, 'mainTank', 'red', 0, 'hull', 'body');
    const fresh = cache.get(150, 'mainTank', 'blue', 0, 'hull', 'body');
    expect(fresh).not.toBe(old);
    expect(fresh.width).toBe(150);
    expect(drawn).toHaveLength(3);
    // Their memory is freed at once.
    expect(canvases.slice(0, 2).map(({ canvas }) => canvas.width)).toEqual([0, 0]);

    cache.get(150, 'mainTank', 'blue', 0, 'hull', 'body');
    expect(drawn).toHaveLength(3);
  });
});

describe('levelFor', () => {
  it('keeps a scale within a quarter of its level, so sprites stay sharp', () => {
    for (let scale = 8; scale <= 200; scale += 1.7) {
      const level = levelFor(scale);
      expect(Number.isInteger(level)).toBe(true);
      expect(level / scale).toBeGreaterThan(0.8);
      expect(level / scale).toBeLessThan(1.25);
    }
  });

  it('stays the same for a small change and changes for a big one', () => {
    expect(levelFor(120)).toBe(levelFor(121));
    expect(levelFor(120)).not.toBe(levelFor(180));
  });
});
