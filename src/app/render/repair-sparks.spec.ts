import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../../game/buildings/building';
import { secondsToTicks } from '../../game/clock';
import type { Faction } from '../../game/faction';
import type { MissionState } from '../../game/mission';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit, type Unit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { look } from '../../game/vision';
import { HIJACK_INK, INTERFACE_INK, REPAIR_INK } from './palette';
import { drawRepairs } from './repair-sparks';
import { fakeCanvas } from './testing/fake-canvas';
import { ART_SCALE, REPAIR_CLAW, TOP_OFFSET } from './unit-sprites';

// 40 pixels to a tile, as on a phone. The screen shows x 7 to 23 and y 9 to 21.
const camera = { centre: { x: 15, y: 15 }, zoom: 40, viewport: { width: 640, height: 480 } };
const onScreen = (x: number, y: number) => ({ x: (x - 15) * 40 + 320, y: (y - 15) * 40 + 240 });

const ROWS = [`B${'.'.repeat(39)}`, ...Array<string>(39).fill('.'.repeat(40))] as const;
const openGround = (): MissionState => missionOn(...ROWS);

/** A bot that is at work on a target: it has the order and is within reach. */
function atWork(
  state: MissionState,
  target: Unit | Building,
  x: number,
  y: number,
  faction: Faction = 'blue',
): Unit {
  const bot = createUnit(state, 'repairBot', faction, x, y);
  bot.order = { type: 'repair', targetId: target.id, chase: null };
  return bot;
}

function damagedTank(state: MissionState, x = 15, y = 15, faction: Faction = 'blue'): Unit {
  const tank = createUnit(state, 'mainTank', faction, x, y);
  tank.health -= 50;
  return tank;
}

function damagedBarracks(state: MissionState, x = 14, y = 13): Building {
  const barracks = placeBuilding(state, 'barracks', 'blue', x, y, { finished: true });
  barracks.health -= 50;
  return barracks;
}

interface Options {
  alpha?: number;
  tick?: number;
  selected?: number[];
  fogHidden?: boolean;
  pixelRatio?: number;
}

function draw(state: MissionState, options: Options = {}) {
  const { alpha = 0, tick = 0, selected = [], fogHidden = false, pixelRatio = 1 } = options;
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  context.lineCap = 'butt';
  state.tick = tick;
  drawRepairs(context, state, 'blue', new Set(selected), camera, alpha, pixelRatio, fogHidden);
  /** The dark strokes under the sparks, and the bright ones. */
  const strokes = (ink: string) => screen.shapes.filter((_, i) => screen.shapeInks[i] === ink);
  const sparks = strokes(REPAIR_INK.spark);
  const discs = strokes(INTERFACE_INK.busyDisc).map(({ steps, transform }) => {
    const [a = 1, , , , x = NaN, y = NaN] = transform;
    return { x: x / a, y: y / a, radius: Number(steps[0]?.split(' ')[3]) };
  });
  const bars = screen.rects.filter((_, i) => screen.rectInks[i] === INTERFACE_INK.under);
  return { screen, context, sparks, discs, bars };
}

/** The point where each spark starts, from its path. */
const starts = (sparks: { steps: string[] }[]) =>
  sparks.map(({ steps }) => {
    const [, x, y] = (steps[0] ?? '').split(' ').map(Number);
    return { x: x as number, y: y as number };
  });

describe('showing repairs (AC-UNT-008.6)', () => {
  it('shows nothing while nothing is being repaired', () => {
    const state = openGround();
    const tank = damagedTank(state);
    const idle = createUnit(state, 'repairBot', 'blue', 13.5, 15);
    const onItsWay = atWork(state, tank, 9, 15);
    for (const bot of [idle, onItsWay]) expect(bot.health).toBeGreaterThan(0);
    const { screen } = draw(state);
    expect(screen.order).toEqual([]);
  });

  it('shows sparks, a sign and the health bar of the target while a bot is at work', () => {
    const state = openGround();
    atWork(state, damagedTank(state), 13.8, 15);
    const { sparks, discs, bars, screen } = draw(state);
    expect(sparks.length).toBeGreaterThanOrEqual(3);
    expect(discs).toHaveLength(1);
    expect(screen.shapeInks).toContain(REPAIR_INK.sign);
    expect(bars).toHaveLength(1);
  });

  it('has the sparks fly out from the claw, which turns with the bot between two ticks', () => {
    const state = openGround();
    const tank = damagedTank(state);
    const bot = atWork(state, tank, 15, 13.8);
    Object.assign(bot, { hullAngle: Math.PI / 2, prevHullAngle: Math.PI / 2, prevX: 14.6 });
    const { sparks } = draw(state, { alpha: 0.5 });
    // Turned a quarter, what is ahead of the bot is below it, and what is right is left.
    const claw = onScreen(
      14.8 - REPAIR_CLAW.y + TOP_OFFSET.hull.x,
      13.8 + REPAIR_CLAW.x + TOP_OFFSET.hull.y,
    );
    expect(REPAIR_CLAW.x).toBeCloseTo(14 * ART_SCALE.repairBot);
    for (const start of starts(sparks)) {
      expect(Math.hypot(start.x - claw.x, start.y - claw.y)).toBeLessThan(0.35 * 40);
      // Ahead of the claw, not back over the bot.
      expect(start.y).toBeGreaterThanOrEqual(claw.y - 0.01);
    }
  });

  it("flickers by the mission's own time, so that it stands still while paused", () => {
    const state = openGround();
    atWork(state, damagedTank(state), 13.8, 15);
    const picture = (tick: number, alpha: number) =>
      draw(state, { tick, alpha }).sparks.map(({ steps, alpha: opacity }) => [steps, opacity]);
    expect(picture(7, 0.25)).toEqual(picture(7, 0.25));
    expect(picture(9, 0.25)).not.toEqual(picture(7, 0.25));
  });

  it('puts the sign of a building in its upper left corner, inside it', () => {
    const state = openGround();
    const barracks = damagedBarracks(state);
    atWork(state, barracks, 13.5, 13.5);
    const [disc] = draw(state).discs;
    const corner = onScreen(barracks.x, barracks.y);
    expect(disc?.radius).toBe(8);
    expect((disc?.x ?? 0) - 8).toBeGreaterThanOrEqual(corner.x);
    expect((disc?.y ?? 0) - 8).toBeGreaterThanOrEqual(corner.y);
    expect((disc?.x ?? 0) + 8).toBeLessThan(corner.x + 40);
  });

  it('puts the sign of a vehicle left of its health bar, clear of it', () => {
    const state = openGround();
    atWork(state, damagedTank(state), 16.2, 15);
    const { discs, bars } = draw(state);
    const [disc] = discs;
    const [bar] = bars;
    expect(disc?.radius).toBe(8);
    expect((disc?.x ?? 0) + 8).toBeLessThan(bar?.x ?? 0);
    expect(disc?.y).toBeCloseTo((bar?.y ?? 0) + (bar?.height ?? 0) / 2);
  });

  it.each([
    ['a vehicle', (state: MissionState) => damagedTank(state)],
    ['a building', (state: MissionState) => damagedBarracks(state)],
  ])('marks %s once, however many bots work on it', (_, create) => {
    const state = openGround();
    const target = create(state);
    atWork(state, target, 13.8, 14.5);
    const one = draw(state);
    atWork(state, target, 14.5, 14.2);
    const two = draw(state);
    expect(two.sparks).toHaveLength(2 * one.sparks.length);
    expect(two.discs).toHaveLength(1);
    expect(two.bars).toHaveLength(1);
  });

  it('leaves the health bar of a target that a flare hurts to the heat over it', () => {
    const state = openGround();
    const scout = createUnit(state, 'scoutVehicle', 'blue', 15, 15);
    scout.health -= 50;
    atWork(state, scout, 13.8, 15);
    const during = secondsToTicks(VALUES.flares.first + 5);
    expect(draw(state, { tick: during }).bars).toHaveLength(1);
    state.flaresHurtUnits = true;
    const { bars, discs } = draw(state, { tick: during });
    expect(bars).toHaveLength(0);
    expect(discs).toHaveLength(1);
  });

  it('leaves the health bar of a selected target to the selection', () => {
    const state = openGround();
    const tank = damagedTank(state);
    atWork(state, tank, 13.8, 15);
    const { bars, discs } = draw(state, { selected: [tank.id] });
    expect(bars).toHaveLength(0);
    expect(discs).toHaveLength(1);
  });

  describe('through the fog', () => {
    /** An enemy's repair, with the player's scout at a place to see some of it. */
    function enemyRepair(scout: { x: number; y: number } | undefined) {
      const state = coveredMissionOn(...ROWS);
      const tank = damagedTank(state, 16.4, 15, 'red');
      atWork(state, tank, 15, 15, 'red');
      if (scout) createUnit(state, 'scoutVehicle', 'blue', scout.x, scout.y);
      look(state);
      return state;
    }

    it('shows nothing of what the player does not see, unless the fog is hidden', () => {
      const state = enemyRepair(undefined);
      expect(draw(state).screen.order).toEqual([]);
      const { sparks, discs } = draw(state, { fogHidden: true });
      expect(sparks.length).toBeGreaterThan(0);
      expect(discs).toHaveLength(1);
    });

    it('decides for the bot and for its target each on its own', () => {
      const state = enemyRepair(undefined);
      const [tank, bot] = state.units as [Unit, Unit];
      const sight = state.vision.blue.watchers;
      const see = (unit: Unit) =>
        (sight[Math.floor(unit.y) * state.map.width + Math.floor(unit.x)] = 1);
      see(bot);
      expect(draw(state).sparks.length).toBeGreaterThan(0);
      expect(draw(state).discs).toHaveLength(0);
      sight.fill(0);
      see(tank);
      expect(draw(state).sparks).toHaveLength(0);
      expect(draw(state).discs).toHaveLength(1);
      expect(draw(state).bars).toHaveLength(1);
    });
  });

  it('marks a target on the screen whose bot is off it, and the other way round', () => {
    const state = openGround();
    // The tank is at the left edge, and the bot just too far out to be seen.
    const tank = damagedTank(state, 7.1, 15);
    const bot = atWork(state, tank, 5.9, 15);
    expect(draw(state).discs).toHaveLength(1);
    expect(draw(state).sparks).toHaveLength(0);
    // Now it is the bot that is on the screen.
    Object.assign(bot, { x: 6.8, prevX: 6.8 });
    Object.assign(tank, { x: 5.4, prevX: 5.4 });
    expect(draw(state).discs).toHaveLength(0);
    expect(draw(state).sparks.length).toBeGreaterThan(0);
  });

  it('draws in CSS pixels, and leaves the ends of lines and the opacity as they were', () => {
    const state = openGround();
    atWork(state, damagedTank(state), 13.8, 15);
    const { context, sparks } = draw(state, { pixelRatio: 2 });
    expect(sparks[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
    expect(context.lineCap).toBe('butt');
    expect(context.globalAlpha).toBe(1);
  });
});

describe('showing a hijacking (AC-UNT-010.2)', () => {
  const HALF = secondsToTicks(VALUES.hijack.time) / 2;

  function hijacking(state = openGround(), workedTicks = HALF, y = 14) {
    const building =
      state.buildings[0] ?? placeBuilding(state, 'barracks', 'red', 14, 13, { finished: true });
    const bot = createUnit(state, 'repairBot', 'blue', 13.4, y);
    bot.order = {
      type: 'hijack',
      targetId: building.id,
      remembered: null,
      workedTicks,
      chase: null,
    };
    return { state, building, bot };
  }

  /** The arcs that are filled, as the angles from and to which they go. */
  const filled = (state: MissionState, options: Options = {}) => {
    const { screen } = draw(state, options);
    return screen.shapes
      .filter((_, i) => screen.shapeInks[i] === HIJACK_INK.done)
      .map(({ steps, transform }) => {
        const [, x, y, radius, from, to] = (steps[0] ?? '').split(' ').map(Number);
        const [a = 1, , , , left = 0, top = 0] = transform;
        return {
          x: (x as number) + left / a,
          y: (y as number) + top / a,
          radius: radius as number,
          turn: ((to as number) - (from as number)) / (2 * Math.PI),
        };
      });
  };

  it('shows sparks at the bot, and a ring in the middle of the building that fills up', () => {
    const { state, bot } = hijacking();
    expect(draw(state).sparks.length).toBeGreaterThanOrEqual(3);
    const [ring, ...others] = filled(state);
    expect(others).toEqual([]);
    const middle = onScreen(15, 14);
    expect(ring?.x).toBeCloseTo(middle.x);
    expect(ring?.y).toBeCloseTo(middle.y);
    // Inside the building.
    expect(ring?.radius).toBeLessThan(40);
    expect(ring?.turn).toBeCloseTo(0.5);
    Object.assign(bot.order ?? {}, { workedTicks: HALF * 1.5 });
    expect(filled(state)[0]?.turn).toBeCloseTo(0.75);
  });

  it('shows one ring for several bots, of the one that is farthest', () => {
    const { state } = hijacking();
    hijacking(state, HALF * 1.5, 13.2);
    hijacking(state, HALF / 2, 14.8);
    const rings = filled(state);
    expect(rings).toHaveLength(1);
    expect(rings[0]?.turn).toBeCloseTo(0.75);
  });

  it('shows nothing while the bot is on its way', () => {
    const { state, bot } = hijacking();
    Object.assign(bot, { x: 9, prevX: 9 });
    expect(draw(state).screen.order).toEqual([]);
  });

  it('leaves out a ring that is off the screen', () => {
    const state = openGround();
    placeBuilding(state, 'barracks', 'red', 30, 13, { finished: true });
    const { bot } = hijacking(state);
    Object.assign(bot, { x: 29.4, prevX: 29.4 });
    expect(filled(state)).toEqual([]);
  });
});
