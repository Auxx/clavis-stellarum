import { loadMap } from '../../game/map/load-map';
import { type MapObjectKind, objectTiles, SHELTER_KINDS, TileKind } from '../../game/map/map-data';
import type { Point } from './camera';
import { CITY_INK, GARDEN_INK, GROUND_INK, JUNGLE_INK, PALETTE, SETTLEMENT_INK } from './palette';
import { drawTerrain, OBJECT_SHADES } from './terrain-art';

/** Points along the curve that is drawn for a loop, which bends towards each corner. */
function alongCurve(loop: readonly Point[]): Point[] {
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return loop.flatMap((corner, i) => {
    const from = middle(loop.at(i - 1) as Point, corner);
    const to = middle(corner, loop[(i + 1) % loop.length] as Point);
    return Array.from({ length: 8 }, (_, step) => {
      const t = step / 8;
      return middleOf(middleOf(from, corner, t), middleOf(corner, to, t), t);
    });
  });
}

function middleOf(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function holds(loop: readonly Point[], { x, y }: Point): boolean {
  let inside = false;
  loop.forEach((a, i) => {
    const b = loop.at(i - 1) as Point;
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}

describe('the shade of an object', () => {
  it.each(SHELTER_KINDS)('of the %s is drawn where its shelter is (AC-MAP-004.1)', (kind) => {
    const shade = alongCurve(OBJECT_SHADES[kind]);
    const tiles = objectTiles({ kind, x: 0, y: 0 });
    const kindAt = (x: number, y: number) => tiles.find((t) => t.x === x && t.y === y)?.kind;
    for (let y = -2; y < 6; y++) {
      for (let x = -2; x < 9; x++) {
        // Under the object itself, it doesn't matter.
        if (kindAt(x, y) === TileKind.Rock) continue;
        const isDrawn = holds(shade, { x: x + 0.5, y: y + 0.5 });
        expect(isDrawn, `tile ${x}, ${y}`).toBe(kindAt(x, y) === TileKind.Shelter);
      }
    }
  });
});

describe('drawing an object', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The colours that a range of a map with one object is filled with, in order. Filling nothing doesn't count. */
  function inksOf(
    rows: string[],
    kind: MapObjectKind,
    minX: number,
    maxX: number,
    looks: { dark?: boolean; jungle?: boolean } = {},
    fuelLeft?: number,
  ) {
    // jsdom has no Path2D or canvas. Any call on these does nothing.
    const ignore = () => undefined;
    // A plain function, because it is called with `new`.
    vi.stubGlobal('Path2D', function () {
      const path = { isEmpty: true };
      return new Proxy(path, {
        get: (_, name) => (name === 'isEmpty' ? path.isEmpty : () => void (path.isEmpty = false)),
      });
    });
    const inks: string[] = [];
    const state: Record<string, unknown> = {
      fill: (path?: { isEmpty: boolean }) => {
        if (!path?.isEmpty) inks.push(String(state['fillStyle']));
      },
    };
    const context = new Proxy(state, { get: (target, key) => target[String(key)] ?? ignore });
    const map = loadMap({ name: 'x', rows, objects: [{ kind, x: 1, y: 1 }], ...looks }, 0);
    if (fuelLeft !== undefined) map.fuelLeft = fuelLeft;
    drawTerrain(context as unknown as CanvasRenderingContext2D, map, {
      minX,
      minY: 0,
      maxX,
      maxY: map.height - 1,
    });
    return inks;
  }

  const row = (start: string) => start.padEnd(40, '.');
  const OVERHANG = [row('B'), row('.####'), row('.####h'), row('..hhhh'), row('R')];
  const WRECK = [row('B'), row('.#####'), row('.#####h'), row('..hhhhh'), row('R')];

  it('is on moss near the dark side, and on sand elsewhere (AC-ENC-003.2)', () => {
    const { sand, moss } = GROUND_INK;
    const light = inksOf(OVERHANG, 'overhang', 0, 39);
    const dark = inksOf(OVERHANG, 'overhang', 0, 39, { dark: true });
    for (const part of ['duneLight', 'duneDark', 'grainLight', 'stone'] as const) {
      expect(light).toContain(sand[part]);
      expect(light).not.toContain(moss[part]);
      expect(dark).toContain(moss[part]);
      expect(dark).not.toContain(sand[part]);
    }
  });

  it('has small plants in a jungle only, and thicket under the rock (AC-MAP-005.1, 005.2)', () => {
    const wooded = [...OVERHANG, row('tttt####')];
    const moss = inksOf(wooded, 'overhang', 0, 39, { dark: true });
    const jungle = inksOf(wooded, 'overhang', 0, 39, { jungle: true });
    const { sprout, leaf } = JUNGLE_INK;
    expect([moss.includes(sprout), jungle.includes(sprout)]).toEqual([false, true]);
    for (const inks of [moss, jungle]) {
      expect(inks).toContain(leaf);
      expect(inks.indexOf(leaf)).toBeLessThan(inks.indexOf(PALETTE.rock));
    }
    expect(inksOf(OVERHANG, 'overhang', 0, 39, { jungle: true })).not.toContain(leaf);
  });

  it.each([
    ['overhang', OVERHANG, PALETTE.rockTop],
    ['wreck', WRECK, PALETTE.wreck],
  ] as const)('draws the %s over its shade', (kind, rows, ink) => {
    const inks = inksOf([...rows], kind, 0, 15);
    expect(inks).toContain(PALETTE.shade);
    expect(inks.lastIndexOf(ink)).toBeGreaterThan(inks.lastIndexOf(PALETTE.shade));
  });

  it('draws the houses and gardens of a settlement, which throw no shade (AC-WAR-006.4)', () => {
    const rows = [row('B'), row('.####'), row('.#####'), row('.#####'), row('..###'), row('R')];
    const inks = inksOf(rows, 'settlement', 0, 15, { jungle: true });
    for (const ink of [SETTLEMENT_INK.wall, SETTLEMENT_INK.crop]) expect(inks).toContain(ink);
    expect(inks).not.toContain(PALETTE.shade);
  });

  it.each([
    ['terrace', 6, 2, CITY_INK.door],
    ['flats', 3, 3, CITY_INK.wall],
    ['glasshouse', 3, 2, CITY_INK.glassLight],
    ['glassDome', 3, 3, CITY_INK.shine],
  ] as const)(
    'draws the %s of a city, which throws no shade (AC-WAR-011.4)',
    (kind, width, height, ink) => {
      const rows = [
        row('B'),
        ...Array<string>(height).fill(row(`.${'#'.repeat(width)}`)),
        row('R'),
      ];
      const inks = inksOf(rows, kind, 0, 15);
      expect(inks).toContain(ink);
      expect(inks).toContain(GARDEN_INK.shrub[0]);
      expect(inks).not.toContain(PALETTE.shade);
    },
  );

  it('draws it only where it reaches', () => {
    expect(inksOf([...WRECK], 'wreck', 16, 31)).not.toContain(PALETTE.wreck);
    // Its shade ends on tile 6, and its scrap on the next one.
    expect(inksOf([...WRECK], 'wreck', 7, 15)).toContain(PALETTE.wreck);
  });

  it('draws the fuel on the burnt ground of the deposit, which is left when it is empty (AC-BLD-010.5)', () => {
    const rows = [...OVERHANG, row('fff'), row('fff'), row('fff')];
    const full = inksOf(rows, 'overhang', 0, 15);
    expect(full).toContain(PALETTE.fuel);
    expect(full.indexOf(PALETTE.depositBed)).toBeLessThan(full.indexOf(PALETTE.fuel));
    const empty = inksOf(rows, 'overhang', 0, 15, {}, 0);
    expect(empty).toContain(PALETTE.depositBed);
    expect(empty).not.toContain(PALETTE.fuel);
    expect(inksOf(OVERHANG, 'overhang', 0, 15)).not.toContain(PALETTE.depositBed);
  });

  it('draws a nest where it reaches, and nowhere else (AC-WLD-004.1)', () => {
    const rows = [row('B'), row('.####'), row('.####h'), row('..hhhh'), row('.........n')];
    expect(inksOf(rows, 'overhang', 0, 15)).toContain(PALETTE.nestHole);
    // Its sand reaches a little into the next tile.
    expect(inksOf(rows, 'overhang', 10, 15)).toContain(PALETTE.nestSand);
    expect(inksOf(rows, 'overhang', 16, 31)).not.toContain(PALETTE.nestHole);
  });
});

describe('the edge of a map', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** How many lines and curves the rock of a map with only ground is made of. */
  function rockOf(openEdge: boolean): number {
    let count = 0;
    vi.stubGlobal('Path2D', function () {
      const path = { size: 0 };
      return new Proxy(path, {
        get: (_, name) => (name === 'size' ? path.size : () => void path.size++),
      });
    });
    const context = new Proxy({} as Record<string, unknown>, {
      get: (target, name) => {
        if (name !== 'fill') return () => undefined;
        return (path?: { size: number }) => {
          if (target['fillStyle'] === PALETTE.rock) count += path?.size ?? 0;
        };
      },
    });
    const map = loadMap({ name: 'x', rows: ['B...', '....'], openEdge }, 0);
    const range = { minX: 0, minY: 0, maxX: 3, maxY: 1 };
    drawTerrain(context as unknown as CanvasRenderingContext2D, map, range);
    return count;
  }

  it('is rock, unless the map says that it is open (AC-APP-009.2)', () => {
    expect(rockOf(false)).toBeGreaterThan(0);
    expect(rockOf(true)).toBe(0);
  });
});
