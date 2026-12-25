import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../../game/clock';
import { createMission, type MissionState } from '../../game/mission';
import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import type { Goal } from '../../game/story/goals';
import type { Camera, Point } from './camera';
import { drawGoalMarks } from './goal-marks';
import { INTERFACE_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

/** Shows x from 40 to 60 and y from 30 to 70. The free part is 60 to 660 pixels down. */
const CAMERA: Camera = {
  centre: { x: 50, y: 50 },
  zoom: 20,
  viewport: { width: 400, height: 800, top: 60, bottom: 140, sides: 10 },
};
const MIDDLE = { x: 200, y: 360 };

const goal = (place: Point | null, done = false, otherPlaces: Point[] = []): Goal => ({
  id: 'goal',
  done,
  count: null,
  ticksLeft: null,
  place,
  otherPlaces,
});

function mission(goals: Goal[]): MissionState {
  const state = createMission({ scenario: ARRIVAL_FEE, seed: 1 });
  if (!state.story) throw new Error('no story');
  state.story.goals = goals;
  return state;
}

function draw(goals: Goal[], camera = CAMERA, pixelRatio = 1, pulse?: number) {
  return drawState(mission(goals), camera, pixelRatio, pulse);
}

function drawState(state: MissionState, camera = CAMERA, pixelRatio = 1, pulse?: number) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawGoalMarks(context, state, camera, 0, pixelRatio, pulse);
  expect(context.globalAlpha).toBe(1);
  return screen;
}

/** Where the only mark is and which way it points, and whether it is an arrow. */
function markOf(place: Point, camera = CAMERA) {
  const { shapes } = draw([goal(place)], camera);
  const [cos = NaN, sin = NaN, , , x = NaN, y = NaN] = shapes.at(-1)?.transform ?? [];
  // The mark has a ring besides.
  const isArrow = shapes.length === 2;
  return { x, y, angle: Math.atan2(sin, cos), isArrow };
}

describe('goal marks (AC-STO-003.3, AC-STO-003.8)', () => {
  it('draws nothing for a goal that is done or has no place', () => {
    expect(draw([goal({ x: 50, y: 50 }, true), goal(null)]).shapes).toEqual([]);
    expect(draw([goal({ x: 5, y: 5 }, true)]).shapes).toEqual([]);
  });

  it('marks a place on the screen itself, in yellow over dark', () => {
    expect(markOf({ x: 52, y: 47 })).toMatchObject({ x: 240, y: 340, isArrow: false });
    const { shapeInks } = draw([goal({ x: 52, y: 47 })]);
    const { under, goal: yellow } = INTERFACE_INK;
    expect(shapeInks).toEqual([under, yellow, under, yellow]);
  });

  it('has a ring that grows and fades with the pulse, and a diamond that does neither (D-35.10)', () => {
    const at = (pulse?: number) => {
      const { shapes } = draw([goal({ x: 52, y: 47 })], CAMERA, 1, pulse);
      const [ring, , diamond] = shapes;
      const size = Math.abs(Number(ring?.steps[0]?.split(' ')[2]));
      return { size, alpha: ring?.alpha ?? NaN, diamond };
    };
    const [start, middle, end] = [at(0), at(0.5), at(0.99)];
    expect(start.alpha).toBe(1);
    expect(middle.size).toBeGreaterThan(start.size);
    expect(middle.alpha).toBeLessThan(start.alpha);
    expect(end.size).toBeGreaterThan(middle.size);
    expect(end.alpha).toBeCloseTo(0);
    expect(middle.diamond).toEqual(start.diamond);
    expect(middle.diamond?.alpha).toBe(1);
    // For a device that asks for less motion.
    expect(at()).toMatchObject({ size: 16, alpha: 1 });
  });

  it.each([
    ['right', { x: 90, y: 48 }, { x: 366, y: 360, angle: 0 }],
    ['left', { x: 10, y: 48 }, { x: 34, y: 360, angle: Math.PI }],
    ['top', { x: 50, y: 5 }, { x: 200, y: 84, angle: -Math.PI / 2 }],
    ['bottom', { x: 50, y: 95 }, { x: 200, y: 636, angle: Math.PI / 2 }],
  ])('has an arrow at the %s edge that points out of the screen', (_, place, expected) => {
    const mark = markOf(place);
    expect(mark.isArrow).toBe(true);
    expect(mark.x).toBeCloseTo(expected.x);
    expect(mark.y).toBeCloseTo(expected.y);
    expect(mark.angle).toBeCloseTo(expected.angle);
  });

  it('points at the place from anywhere, clear of the top bar, the buttons and the notch', () => {
    for (let turn = 0; turn < Math.PI * 2; turn += 0.1) {
      const place = { x: 50 + 60 * Math.cos(turn), y: 48 + 60 * Math.sin(turn) };
      const { x, y, angle } = markOf(place);
      expect(x).toBeGreaterThanOrEqual(33.9);
      expect(x).toBeLessThanOrEqual(366.1);
      expect(y).toBeGreaterThanOrEqual(83.9);
      expect(y).toBeLessThanOrEqual(636.1);
      const toPlace = Math.atan2((place.y - 50) * 20 + 400 - y, (place.x - 50) * 20 + 200 - x);
      expect(Math.cos(angle - toPlace)).toBeCloseTo(1);
    }
  });

  it('turns into the mark without a jump when the place comes on the screen', () => {
    const before = markOf({ x: 58.31, y: 48 });
    const after = markOf({ x: 58.29, y: 48 });
    expect([before.isArrow, after.isArrow]).toEqual([true, false]);
    expect(Math.abs(before.x - after.x)).toBeLessThan(1);
  });

  it('points at a place that is on the screen but under the buttons', () => {
    expect(markOf({ x: 50, y: 69 }).isArrow).toBe(true);
  });

  it('marks every current goal, at the same size at every zoom', () => {
    const goals = [goal({ x: 50, y: 50 }), goal({ x: 90, y: 48 })];
    const near = draw(goals);
    const far = draw(goals, { ...CAMERA, zoom: 10 });
    expect(near.shapes).toHaveLength(6);
    expect(far.shapes.map(({ steps }) => steps)).toEqual(near.shapes.map(({ steps }) => steps));
  });

  it('marks every place of a goal that has several (AC-STO-003.8)', () => {
    const places = [
      { x: 48, y: 50 },
      { x: 53, y: 45 },
    ];
    const { shapes } = draw([goal({ x: 50, y: 50 }, false, places)]);
    const marked = shapes.map(({ transform }) => transform.slice(4));
    // The first place is drawn last. Each mark has a ring besides.
    expect(marked.filter((_, i) => i % 4 === 0)).toEqual([
      [160, 400],
      [260, 300],
      [200, 400],
    ]);
    expect(draw([goal({ x: 50, y: 50 }, true, places)]).shapes).toEqual([]);
  });

  it('points only at the nearest of several places, and at none while one is on the screen', () => {
    const [near, far, seen] = [
      { x: 75, y: 48 },
      { x: 10, y: 48 },
      { x: 52, y: 47 },
    ];
    const lengths = [goal(far, false, [near]), goal(near, false, [far])].map((one) => {
      const { shapes } = draw([one]);
      expect(shapes.at(-1)?.transform[4]).toBeCloseTo(366);
      return shapes.length;
    });
    // One arrow, without a ring.
    expect(lengths).toEqual([2, 2]);
    const { shapes } = draw([goal(far, false, [seen, near])]);
    expect(shapes).toHaveLength(4);
    for (const { transform } of shapes) expect(transform.slice(4)).toEqual([240, 340]);
  });

  it('is sharp on a screen with more pixels', () => {
    const { shapes } = draw([goal({ x: 90, y: 48 })], CAMERA, 2);
    expect(shapes[0]?.transform.map((value) => Math.round(value) + 0)).toEqual([
      2,
      0,
      0,
      2,
      732,
      MIDDLE.y * 2,
    ]);
  });
});

describe('the spinner while the last words are heard (AC-STO-003.9)', () => {
  /** With all goals done, and the mission waiting to end. */
  function waiting(place: Point | null = { x: 52, y: 47 }): MissionState {
    const state = mission([goal({ x: 45, y: 45 }, true), goal(place, true)]);
    if (state.story) state.story.endsAt = state.tick + 100;
    return state;
  }

  it('is over the place of the last goal, like that of a busy building', () => {
    const { shapes, shapeInks } = drawState(waiting());
    expect(shapeInks).toEqual([INTERFACE_INK.busyDisc, INTERFACE_INK.busyArc]);
    for (const { transform } of shapes) expect(transform.slice(4)).toEqual([240, 340]);
  });

  it('turns with the time of the mission, so that it stands still while paused', () => {
    const state = waiting();
    const arc = () => drawState(state).shapes[1]?.steps;
    const before = arc();
    expect(arc()).toEqual(before);
    state.tick += secondsToTicks(0.25);
    expect(arc()).not.toEqual(before);
  });

  it('is not there before the last goal is done, nor once the mission is over', () => {
    const state = waiting();
    if (state.story) state.story.endsAt = null;
    expect(drawState(state).shapes).toEqual([]);
    const over = waiting();
    over.result = {} as NonNullable<MissionState['result']>;
    expect(drawState(over).shapes).toEqual([]);
  });

  it('is not there for a last goal without a place', () => {
    expect(drawState(waiting(null)).shapes).toEqual([]);
  });
});
