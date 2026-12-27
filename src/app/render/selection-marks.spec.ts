import { type Building, placeBuilding } from '../../game/buildings/building';
import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { mutate } from '../../game/units/living';
import { createUnit, type Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { INTERFACE_INK } from './palette';
import {
  drawBuildingHealthBars,
  drawBuildingRings,
  drawHealthBars,
  drawSelectionRings,
  RING_RADIUS,
} from './selection-marks';
import { fakeCanvas } from './testing/fake-canvas';

/** The health bars of a mission without research. */
const healthBars: typeof drawSelectionRings = (context, ...rest) =>
  drawHealthBars(context, { bonuses: [] }, ...rest);
type DrawMarks = (
  context: CanvasRenderingContext2D,
  buildings: readonly Building[],
  selected: ReadonlySet<number>,
  camera: Camera,
  pixelRatio: number,
) => void;

const healthBarsOfBuildings: DrawMarks = (context, ...rest) =>
  drawBuildingHealthBars(context, { bonuses: [] }, ...rest);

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
      const { rects } = draw(units, [1], healthBars);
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
      expect(draw(units, [1], healthBars).rectInks[1]).toBe(ink);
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
      expect(draw(units, [1, 3], healthBars).rects).toHaveLength(2);
    });

    it('keeps the bar a readable size when zoomed far out', () => {
      const units = unitsAt({ type: 'rifleInfantry', x: 24, y: 24 });
      const screen = fakeCanvas();
      const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
      healthBars(context, units, new Set([1]), { ...camera, zoom: 4 }, 0, 1);
      expect(screen.rects[0]?.width).toBeGreaterThanOrEqual(20);
    });
  });
});

describe('selection marks of buildings (AC-CTL-001.7)', () => {
  // The middle of the screen is tile (24, 24), 20 pixels to a tile.
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** A barracks (2 x 2 tiles) at tile (26, 24) and a fuel plant at (30, 24), which is off the screen. */
  function buildings(): Building[] {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    // Only these two, not red's camp.
    mission.buildings = [];
    placeBuilding(mission, 'barracks', 'blue', 26, 24, { finished: true });
    placeBuilding(mission, 'fuelPlant', 'blue', 30, 24, { finished: true });
    return mission.buildings;
  }

  function draw(mark: DrawMarks, list: readonly Building[], selected: number[], pixelRatio = 1) {
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    mark(context, list, new Set(selected), camera, pixelRatio);
    return screen;
  }

  describe('ring', () => {
    it('draws one round the footprint of each selected building and none for the others', () => {
      const list = buildings();
      expect(draw(drawBuildingRings, list, []).shapes).toEqual([]);
      const { shapes } = draw(drawBuildingRings, list, [list[0]?.id ?? 0]);
      // A dark line below a light one.
      expect(shapes).toHaveLength(2);
      expect(shapes.map((shape) => shape.steps.length)).toEqual([1, 1]);
    });

    it('is a rectangle a little larger than the footprint, which is 2 tiles at 20 pixels', () => {
      const list = buildings();
      const { shapes } = draw(drawBuildingRings, list, [list[0]?.id ?? 0]);
      const [, x = 0, y = 0, w = 0, h = 0] = (shapes[0]?.steps[0] ?? '').split(' ').map(Number);
      // The footprint is from x = 120 to 160 and y = 60 to 100.
      expect(x).toBeLessThan(120);
      expect(y).toBeLessThan(60);
      expect(x + w).toBeGreaterThan(160);
      expect(y + h).toBeGreaterThan(100);
      expect(x + w / 2).toBeCloseTo(140);
      expect(y + h / 2).toBeCloseTo(80);
    });

    it('scales with the device pixel ratio, and skips buildings off the screen', () => {
      const list = buildings();
      const sharp = draw(drawBuildingRings, list, [list[0]?.id ?? 0], 2).shapes[0];
      expect(sharp?.transform).toEqual([2, 0, 0, 2, 0, 0]);
      expect(draw(drawBuildingRings, list, [list[1]?.id ?? 0]).shapes).toEqual([]);
      const far = buildings();
      const [building] = far;
      if (building) building.x = 60;
      expect(draw(drawBuildingRings, far, [building?.id ?? 0]).shapes).toEqual([]);
    });
  });

  describe('health bar', () => {
    it('is drawn above each selected building, as wide as it is, in two parts', () => {
      const list = buildings();
      expect(draw(healthBarsOfBuildings, list, []).rects).toEqual([]);
      const { rects, rectInks } = draw(healthBarsOfBuildings, list, [list[0]?.id ?? 0]);
      expect(rects).toHaveLength(2);
      const [back, front] = rects;
      expect(back?.y).toBeLessThan(60);
      expect(back?.x).toBeCloseTo(140 - (back?.width ?? 0) / 2);
      expect(back?.width).toBeGreaterThanOrEqual(40 - 1);
      expect(front).toMatchObject({ x: back?.x, y: back?.y, height: back?.height });
      expect(front?.width).toBe(back?.width);
      expect(rectInks[1]).toBe(INTERFACE_INK.healthGood);
    });

    it('shows the share of health left, in the colour for it', () => {
      const list = buildings();
      const [barracks] = list;
      if (!barracks) throw new Error('no building');
      const full = VALUES.buildings.barracks.health;
      for (const [share, ink] of [
        [0.6, INTERFACE_INK.healthGood],
        [0.3, INTERFACE_INK.healthHurt],
        [0.1, INTERFACE_INK.healthBad],
      ] as const) {
        barracks.health = full * share;
        const { rects, rectInks } = draw(healthBarsOfBuildings, list, [barracks.id]);
        expect((rects[1]?.width ?? 0) / (rects[0]?.width ?? 1)).toBeCloseTo(share);
        expect(rectInks[1]).toBe(ink);
      }
      barracks.health = full * 2;
      const over = draw(healthBarsOfBuildings, list, [barracks.id]);
      expect(over.rects[1]?.width).toBe(over.rects[0]?.width);
    });

    it('is the same size in CSS pixels whatever the pixel ratio', () => {
      const list = buildings();
      const one = draw(healthBarsOfBuildings, list, [list[0]?.id ?? 0]);
      const two = draw(healthBarsOfBuildings, list, [list[0]?.id ?? 0], 2);
      expect(two.rects[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
      expect(two.rects[0]?.width).toBe(one.rects[0]?.width);
    });
  });
});

describe('health bars with research (REQ-HUB-006)', () => {
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** The share of the bar that is filled, of something with this health. */
  function shareOf(what: 'rifleInfantry' | 'wall', faction: 'blue' | 'red', health: number) {
    const mission = createMission({
      scenario: TEST_MISSION,
      seed: 1,
      bonuses: ['tougherInfantry', 'strongerWalls'],
    });
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    if (what === 'wall') {
      const wall = placeBuilding(mission, 'wall', faction, 24, 24, { finished: true });
      wall.health = health;
      drawBuildingHealthBars(context, mission, [wall], new Set([wall.id]), camera, 1);
    } else {
      const squad = createUnit(mission, what, faction, 24, 24);
      squad.health = health;
      drawHealthBars(context, mission, [squad], new Set([squad.id]), camera, 0, 1);
    }
    return (screen.rects[1]?.width ?? 0) / (screen.rects[0]?.width ?? 1);
  }

  it('are full at the higher number, and show the share of it that is left', () => {
    expect(shareOf('rifleInfantry', 'blue', 144)).toBe(1);
    expect(shareOf('rifleInfantry', 'blue', 72)).toBeCloseTo(0.5);
    expect(shareOf('wall', 'blue', 450)).toBe(1);
    expect(shareOf('wall', 'blue', 225)).toBeCloseTo(0.5);
  });

  it("are as before for red's", () => {
    expect(shareOf('rifleInfantry', 'red', 60)).toBeCloseTo(0.5);
    expect(shareOf('wall', 'red', 150)).toBeCloseTo(0.5);
  });
});

describe('the health bar of a unit with thick skin (AC-UNT-013.7)', () => {
  it('shows the share of the health it can have now', () => {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    const beast = createUnit(mission, 'tamedBeast', 'green', 24, 24);
    mutate(mission, beast, 'thickSkin');
    const { health } = beast;
    const share = () => {
      const { canvas, rects } = fakeCanvas();
      const context = canvas.getContext('2d') as CanvasRenderingContext2D;
      const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
      drawHealthBars(context, mission, [beast], new Set([beast.id]), camera, 0, 1);
      return (rects[1]?.width ?? 0) / (rects[0]?.width ?? 1);
    };
    expect(share()).toBe(1);
    beast.health = health / 2;
    expect(share()).toBeCloseTo(0.5);
  });
});
