import { loadMap, type MapDefinition } from '../../game/map/load-map';
import { tileAt, tileIndex, TileKind } from '../../game/map/map-data';
import { CLEARING_RADIUS, lightsOf, plantsOf } from './jungle-art';
import { GLOW_REACH, GLOW_RINGS, GLOW_SECONDS, glowStrength, STILL_GLOW } from './jungle-glow';
import {
  ARC_INK,
  BEAST_INK,
  EXPLOSION_INK,
  FACTION_SHADES,
  GROUND_INK,
  INTERFACE_INK,
  JUNGLE_INK,
  MARK_INK,
  SHELL_INK,
  SHOT_INK,
} from './palette';
import { DUSK_TINT, DUSK_TINT_STRENGTH } from './lighting';

/** 40 by 30 tiles of which some of the middle is ice, substrate, shelter, a nest, rock and thicket. */
function jungle(more: Partial<MapDefinition> = {}) {
  const rows = Array.from({ length: 30 }, (_, y) => {
    if (y === 0) return 'B'.padEnd(40, '.');
    return y < 10 || y > 20 ? '.'.repeat(40) : '..........iiiissssn###ttt'.padEnd(40, '.');
  });
  return loadMap({ name: 'x', rows, jungle: true, ...more }, 10);
}
const plantsIn = (map: ReturnType<typeof jungle>) => plantsOf(map).filter((plant) => !!plant);

describe('the plants of a jungle (AC-MAP-005.1)', () => {
  it('grow on a jungle only', () => {
    expect(plantsIn(jungle()).length).toBeGreaterThan(50);
    expect(plantsIn(jungle({ jungle: false, dark: true }))).toEqual([]);
  });

  it('stand on open ground with all their leaves, and on nothing else', () => {
    const map = jungle();
    for (const { x, y, size } of plantsIn(map)) {
      for (const [dx, dy] of [
        [-size, 0],
        [size, 0],
        [0, -size],
        [0, size],
      ] as const) {
        expect(tileAt(map, Math.floor(x + dx), Math.floor(y + dy))).toBe(TileKind.Ground);
      }
    }
  });

  it('leave out the tiles below rock and thicket, which rise over them', () => {
    const map = jungle();
    const below = plantsIn(map).filter(({ x, y }) => {
      const above = tileAt(map, Math.floor(x), Math.floor(y) - 1);
      return above === TileKind.Rock || above === TileKind.Thicket;
    });
    expect(below).toEqual([]);
  });

  it('keep away from the marks of places and from what lies about', () => {
    const place = { x: 20, y: 5 };
    const prop = { kind: 'beacon', x: 30.5, y: 25.5 } as const;
    const near = (map: ReturnType<typeof jungle>, { x, y }: { x: number; y: number }) =>
      plantsIn(map).filter((one) => Math.hypot(one.x - x, one.y - y) < CLEARING_RADIUS).length;
    const everywhere = plantsIn(jungle());
    // Where plants are otherwise, so that the test sees something.
    const [first] = everywhere;
    if (!first) throw new Error('no plants');
    const map = jungle({ clearings: [place, { x: first.x, y: first.y }], props: [prop] });
    for (const one of [place, first, prop]) expect(near(map, one)).toBe(0);
    expect(near(jungle(), first)).toBeGreaterThan(0);
  });

  it('do not start to grow where a field has run out', () => {
    const map = jungle();
    const before = plantsIn(map).length;
    for (let y = 10; y <= 20; y++) {
      for (let x = 14; x < 18; x++) map.tiles[tileIndex(map, x, y)] = TileKind.Ground;
    }
    expect(plantsIn(map)).toHaveLength(before);
  });
});

describe('the glow (AC-MAP-005.3)', () => {
  it('is on every dark map with thicket or small plants, and on no other', () => {
    const lights = (more: Partial<MapDefinition>) =>
      lightsOf(jungle({ jungle: false, ...more })).filter((light) => !!light);
    const open = Array<string>(8).fill('.'.repeat(20));
    open[0] = 'B'.padEnd(20, '.');
    expect(lights({ rows: open, dark: true })).toEqual([]);
    expect(lights({ rows: open, jungle: true }).length).toBeGreaterThan(0);
    const thicket = [...open, 't'.repeat(20)];
    expect(lights({ rows: thicket, dark: true }).length).toBeGreaterThan(0);
    // It is too light there for a glow, which would be brighter than some marks.
    expect(lights({ rows: thicket })).toEqual([]);
  });

  it('never has the bright middle of one light in the glow of another', () => {
    const map = jungle();
    const lights = lightsOf(map).filter((light) => !!light);
    const middle = Math.min(...GLOW_RINGS.map(({ size }) => size)) * GLOW_REACH;
    lights.forEach((one, i) => {
      for (const other of lights.slice(i + 1)) {
        const apart = Math.hypot(one.x - other.x, one.y - other.y);
        expect(apart).toBeGreaterThan(middle * one.scale + GLOW_REACH * other.scale);
        expect(apart).toBeGreaterThan(middle * other.scale + GLOW_REACH * one.scale);
      }
    });
  });

  it('pulses slowly, and never beyond its full strength', () => {
    const strengths = Array.from({ length: 71 }, (_, i) =>
      glowStrength((i / 70) * GLOW_SECONDS, 0.3),
    );
    expect(Math.max(...strengths)).toBeCloseTo(1, 1);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(1);
    expect(Math.min(...strengths)).toBeGreaterThan(0.4);
    expect(Math.min(...strengths)).toBeLessThan(STILL_GLOW);
    expect(GLOW_SECONDS).toBeGreaterThanOrEqual(5);
  });

  it('is dimmer at its brightest than units, marks and shots', () => {
    const rgb = (ink: string) => [1, 3, 5].map((from) => parseInt(ink.slice(from, from + 2), 16));
    const light = (colour: number[]) =>
      [0.2126, 0.7152, 0.0722].reduce((sum, part, i) => sum + part * (colour[i] ?? 0), 0);
    const over = (under: number[], ink: string, opacity: number) =>
      rgb(ink).map((part, i) => part * opacity + (under[i] ?? 0) * (1 - opacity));
    // The lightest that is under it: the lit leaves of a plant, and moss, which the middle doesn't reach.
    const brightest = [JUNGLE_INK.sproutLight, JUNGLE_INK.leafLight, GROUND_INK.moss.duneLight].map(
      (ink, i) => {
        const rings: readonly { opacity: number }[] = i < 2 ? GLOW_RINGS : GLOW_RINGS.slice(0, -1);
        const dusky = over(rgb(ink), DUSK_TINT, DUSK_TINT_STRENGTH);
        // All rings over each other, at full strength.
        return JUNGLE_INK.glow.map((glow) =>
          light(rings.reduce((under, { opacity }) => over(under, glow, opacity), dusky)),
        );
      },
    );
    const told = [
      ...Object.values(FACTION_SHADES).map(([lightest]) => lightest),
      ...Object.values(MARK_INK),
      INTERFACE_INK.move,
      INTERFACE_INK.attack,
      INTERFACE_INK.goal,
      INTERFACE_INK.select,
      INTERFACE_INK.healthBad,
      SHELL_INK.sign,
      EXPLOSION_INK.fire,
      SHOT_INK.tracer,
      SHOT_INK.rocket,
      ARC_INK.glow,
      BEAST_INK.implant,
    ].map((ink) => light(rgb(ink)));
    expect(Math.max(...brightest.flat())).toBeLessThan(Math.min(...told));
  });
});
