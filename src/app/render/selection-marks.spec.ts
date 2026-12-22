import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import type { Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { INTERFACE_INK } from './palette';
import { drawHealthBars, drawSelectionRings, RING_RADIUS } from './selection-marks';
import { fakeCanvas } from './testing/fake-canvas';

describe('selection marks', () => {
  // The middle of the screen is tile (24, 24), 20 pixels to a tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  function unitsAt(...places: { type: Unit['type']; x: number; y: number }[]): Unit[] {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    const [template] = mission.units;
    if (!template) throw new Error('no unit');
    return places.map(({ type, x, y }, i) => ({
      ...template,
      id: i + 1,
      type,
      x,
      y,
      prevX: x,
      prevY: y,
      health: VALUES.units[type].health,
    }));
  }

  function draw(
    units: Unit[],
    selected: number[],
    mark: typeof drawSelectionRings,
    pixelRatio = 1,
    alpha = 0,
  ) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    mark(context, units, new Set(selected), camera, alpha, pixelRatio);
    return screen;
  }

  describe('rings under units (AC-CTL-001.7)', () => {
    it('draws one under each selected unit and none under the others', () => {
      const units = unitsAt(
        { type: 'mainTank', x: 24, y: 24 },
        { type: 'rifleInfantry', x: 25, y: 24 },
        { type: 'rifleInfantry', x: 22, y: 24 },
      );
      const { shapes } = draw(units, [1, 3], drawSelectionRings);
      // One for each: a ring is drawn in two steps, a dark line below a light one.
      expect(shapes.length).toBe(4);
    });

    it('is a circle centred on the unit', () => {
      const units = unitsAt({ type: 'mainTank', x: 25, y: 23 });
      const { shapes } = draw(units, [1], drawSelectionRings);
      const [a, , , , x, y] = shapes[0]?.transform ?? [];
      const d = shapes[0]?.transform[3];
      // One tile right of and above the middle of the screen.
      expect([x, y]).toEqual([100, 40]);
      expect(a).toBe(d);
      expect(shapes[0]?.steps[0]).toBe(
        `arc 0 0 ${RING_RADIUS.mainTank * camera.zoom} 0 ${Math.PI * 2}`,
      );
    });

    it('follows the unit between ticks', () => {
      const [unit] = unitsAt({ type: 'mainTank', x: 25, y: 24 });
      if (!unit) throw new Error('no unit');
      unit.prevX = 24;
      const { shapes } = draw([unit], [1], drawSelectionRings, 1, 0.5);
      expect(shapes[0]?.transform[4]).toBe(90);
    });

    it('scales with the device pixel ratio', () => {
      const units = unitsAt({ type: 'mainTank', x: 24, y: 24 });
      const { shapes } = draw(units, [1], drawSelectionRings, 2);
      expect(shapes[0]?.transform[4]).toBe(160);
      expect(shapes[0]?.transform[5]).toBe(120);
    });

    it('skips units that are off the screen', () => {
      const units = unitsAt({ type: 'mainTank', x: 60, y: 24 });
      expect(draw(units, [1], drawSelectionRings).shapes).toEqual([]);
    });

    it('draws nothing when nothing is selected', () => {
      const units = unitsAt({ type: 'mainTank', x: 24, y: 24 });
      expect(draw(units, [], drawSelectionRings).shapes).toEqual([]);
    });
  });

  describe('health bars above units (AC-CTL-001.7)', () => {
    /** The tank's bar, a background and then the part that is left. */
    function bar(health: number) {
      const units = unitsAt({ type: 'mainTank', x: 24, y: 24 });
      if (units[0]) units[0].health = health;
      const { rects } = draw(units, [1], drawHealthBars);
      return rects;
    }

    it('shows full health as a full bar, centred over the unit and above it', () => {
      const [back, fill] = bar(VALUES.units.mainTank.health);
      expect(back?.width).toBeGreaterThan(0);
      expect(fill).toMatchObject({ x: back?.x, y: back?.y, width: back?.width });
      // Above the middle of the screen, which is where the unit stands.
      expect((back?.y ?? 0) + (back?.height ?? 0)).toBeLessThan(60);
      expect((back?.x ?? 0) + (back?.width ?? 0) / 2).toBeCloseTo(80);
    });

    it('shows half health as half a bar, from the left', () => {
      const [back, fill] = bar(VALUES.units.mainTank.health / 2);
      expect(fill?.x).toBe(back?.x);
      expect(fill?.width).toBeCloseTo((back?.width ?? 0) / 2);
    });

    it.each([
      [1, INTERFACE_INK.healthGood],
      [0.5, INTERFACE_INK.healthHurt],
      [0.25, INTERFACE_INK.healthBad],
    ])('colours a bar at a share of %s', (share, ink) => {
      const units = unitsAt({ type: 'mainTank', x: 24, y: 24 });
      if (units[0]) units[0].health = VALUES.units.mainTank.health * share;
      expect(draw(units, [1], drawHealthBars).rectInks[1]).toBe(ink);
    });

    it('never shows an empty or negative bar as more than nothing', () => {
      const [, fill] = bar(-5);
      expect(fill?.width ?? 0).toBe(0);
    });

    it('draws only for selected units, and not for those off the screen', () => {
      const units = unitsAt(
        { type: 'mainTank', x: 24, y: 24 },
        { type: 'mainTank', x: 25, y: 24 },
        { type: 'mainTank', x: 60, y: 24 },
      );
      expect(draw(units, [1, 3], drawHealthBars).rects).toHaveLength(2);
    });

    it('keeps the bar a readable size when zoomed far out', () => {
      const units = unitsAt({ type: 'rifleInfantry', x: 24, y: 24 });
      const screen = fakeCanvas();
      const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
      drawHealthBars(context, units, new Set([1]), { ...camera, zoom: 4 }, 0, 1);
      expect(screen.rects[0]?.width).toBeGreaterThanOrEqual(20);
    });
  });
});
