import { describe, expect, it } from 'vitest';
import { secondsToTicks, TICK_RATE } from '../../game/clock';
import { tileIndex, TileKind } from '../../game/map/map-data';
import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit, type Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { drawFlareHeat, HEAT_PERIOD, heatPhase } from './flare-heat';
import { FLARE_INK, INTERFACE_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

describe('flare heat (AC-ECO-006.4)', () => {
  // 20 pixels to a tile, the middle of the screen is tile (24, 24).
  const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };

  /** A mission with a flare under way that hurts units, and one unit in the open. */
  function burning(): { state: MissionState; unit: Unit } {
    const state = createMission({
      scenario: { ...TEST_MISSION, uncovered: true, flaresHurtUnits: true },
      seed: 1,
    });
    state.units = [];
    state.tick = secondsToTicks(VALUES.flares.first + 5);
    return { state, unit: createUnit(state, 'rifleInfantry', 'blue', 24.5, 24.5) };
  }

  function draw(
    state: MissionState,
    units: readonly Unit[],
    options: { selected?: number[]; alpha?: number; pixelRatio?: number } = {},
  ) {
    const { selected = [], alpha = 0, pixelRatio = 1 } = options;
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawFlareHeat(context, state, units, new Set(selected), camera, alpha, pixelRatio);
    return screen;
  }

  it('draws three waves over a unit that is being hurt, each a dark line under a light one', () => {
    const { state, unit } = burning();
    const { shapes, shapeInks, shapeWidths } = draw(state, [unit]);
    expect(shapeInks).toEqual(Array(3).fill([FLARE_INK.heatUnder, FLARE_INK.heat]).flat());
    expect(shapeWidths[0]).toBeGreaterThan(shapeWidths[1] as number);
    // Over the unit: the lines are near its place on the screen, (90, 70).
    for (const { steps } of shapes) {
      const [, x, y] = (steps[0] as string).split(' ').map(Number) as [string, number, number];
      expect(Math.abs(x - 90)).toBeLessThanOrEqual(12);
      expect(Math.abs(y - 70)).toBeLessThanOrEqual(24);
    }
  });

  it('fades each wave as it rises, and does not show it above where it fades out', () => {
    const { state, unit } = burning();
    const heights = [0, 0.5, 0.75].map((fraction) => {
      state.tick =
        secondsToTicks(VALUES.flares.first + 5) + Math.round(fraction * HEAT_PERIOD * TICK_RATE);
      const { shapes } = draw(state, [unit]);
      const [first] = shapes;
      return {
        alpha: first?.alpha as number,
        y: Number((first?.steps[0] as string).split(' ')[2]),
      };
    });
    expect(heights[0]?.alpha).toBeGreaterThan(heights[1]?.alpha as number);
    expect(heights[1]?.alpha).toBeGreaterThan(heights[2]?.alpha as number);
    expect(heights[0]?.y).toBeGreaterThan(heights[1]?.y as number);
    expect(heights[1]?.y).toBeGreaterThan(heights[2]?.y as number);
  });

  it('is brought by the mission’s own time, so that it stands still while paused', () => {
    const { state, unit } = burning();
    const first = draw(state, [unit], { alpha: 0.4 }).shapes;
    const second = draw(state, [unit], { alpha: 0.4 }).shapes;
    expect(second).toEqual(first);
    expect(draw(state, [unit], { alpha: 0.7 }).shapes).not.toEqual(first);
  });

  it('has the same phase a period apart, and the waves a third of a period apart', () => {
    expect(heatPhase(10, 0.5, 0)).toBeCloseTo(heatPhase(10 + HEAT_PERIOD * TICK_RATE, 0.5, 0));
    expect(heatPhase(0, 0, 1) - heatPhase(0, 0, 0)).toBeCloseTo(1 / 3);
  });

  it('draws nothing where nothing is hurt: no flare, a mission without damage, shelter, heavy armour', () => {
    const { state, unit } = burning();
    const tank = createUnit(state, 'mainTank', 'blue', 26.5, 24.5);
    expect(draw(state, [tank]).shapes).toEqual([]);

    state.tick = 0;
    expect(draw(state, [unit]).shapes).toEqual([]);

    state.tick = secondsToTicks(VALUES.flares.first + 5);
    state.flaresHurtUnits = false;
    expect(draw(state, [unit]).shapes).toEqual([]);
    expect(draw(state, [unit]).rects).toEqual([]);
  });

  it('draws nothing over a unit in shelter', () => {
    const { state } = burning();
    // The test mission has no shelter, so a tile is made one.
    state.map.tiles[tileIndex(state.map, 24, 24)] = TileKind.Shelter;
    const hidden = createUnit(state, 'rifleInfantry', 'blue', 24.5, 24.5);
    expect(draw(state, [hidden]).shapes).toEqual([]);
  });

  it('marks enemies too, and only the units it is given, which are those in sight', () => {
    const { state, unit } = burning();
    const enemy = createUnit(state, 'rifleInfantry', 'red', 25.5, 24.5);
    expect(draw(state, [unit, enemy]).shapes).toHaveLength(6 * 2);
    expect(draw(state, [unit]).shapes).toHaveLength(6);
    expect(draw(state, []).shapes).toEqual([]);
  });

  it('shows the health bar of a unit that isn’t selected, and never a second one for a selected unit', () => {
    const { state, unit } = burning();
    unit.health = VALUES.units.rifleInfantry.health / 2;
    const alone = draw(state, [unit]);
    expect(alone.rectInks).toEqual([INTERFACE_INK.under, INTERFACE_INK.healthHurt]);
    expect(alone.rects[1]?.width).toBeCloseTo((alone.rects[0]?.width as number) / 2);
    // The selection draws that of a selected unit.
    expect(draw(state, [unit], { selected: [unit.id] }).rects).toEqual([]);
  });

  it('is in CSS pixels, so that a sharp screen gets the same shapes at a larger transform', () => {
    const { state, unit } = burning();
    const normal = draw(state, [unit]);
    const sharp = draw(state, [unit], { pixelRatio: 2 });
    expect(sharp.shapes.map(({ steps }) => steps)).toEqual(normal.shapes.map(({ steps }) => steps));
    expect(sharp.shapeWidths).toEqual(normal.shapeWidths);
    expect(sharp.shapes[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
    expect(sharp.rects[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it('is not brighter than the text of the interface (D-35.1)', () => {
    const channels = FLARE_INK.heat.slice(1).match(/../g) as string[];
    for (const channel of channels) expect(parseInt(channel, 16)).toBeLessThanOrEqual(0xe9);
  });

  it('leaves the opacity and the ends of lines as they were, for what is drawn after it', () => {
    const { state, unit } = burning();
    const screen = draw(state, [unit]);
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    expect(context.globalAlpha).toBe(1);
    expect([context.lineCap, context.lineJoin]).toEqual(['butt', 'miter']);
  });
});
