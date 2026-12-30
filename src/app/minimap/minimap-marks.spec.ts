import { tileIndex } from '../../game/map/map-data';
import { placeBuilding } from '../../game/buildings/building';
import type { MissionState } from '../../game/mission';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit, type Unit } from '../../game/units/unit';
import { look, rememberBuildings } from '../../game/vision';
import { MINIMAP_INK } from '../render/palette';
import { fakeCanvas } from '../render/testing/fake-canvas';
import { MinimapMarks } from './minimap-marks';

const ROWS = [
  `B${'.'.repeat(39)}`,
  ...Array<string>(10).fill('.'.repeat(40)),
  `${'.'.repeat(39)}R`,
];
const FINISHED = { finished: true };

/** What stands for something: the shape, its colour, its middle and its size in CSS pixels. */
interface Mark {
  shape: 'circle' | 'triangle' | 'cross' | 'diamond' | 'square';
  ink: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function draw(state: MissionState, { scale = 10, pixelRatio = 1, fogHidden = false } = {}) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  new MinimapMarks('blue').draw(context, state, scale, pixelRatio, fogHidden);
  const marks: Mark[] = [];
  const add = (shape: Mark['shape'], ink: string, xs: number[], ys: number[]) => {
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
    marks.push({ shape, ink, ...middle, width: right - left, height: bottom - top });
  };
  screen.shapes.forEach(({ steps, transform }, i) => {
    expect(transform).toEqual([pixelRatio, 0, 0, pixelRatio, 0, 0]);
    const ink = screen.shapeInks[i] as string;
    // The dark edge under each.
    if (ink === MINIMAP_INK.edge) return;
    const points = steps
      .filter((step) => /^(moveTo|lineTo)/.test(step))
      .map((step) => step.split(' ').slice(1).map(Number) as [number, number]);
    const arc = steps.find((step) => step.startsWith('arc'));
    if (arc) {
      const [x = 0, y = 0, radius = 0] = arc.split(' ').slice(1).map(Number);
      add('circle', ink, [x - radius, x + radius], [y - radius, y + radius]);
      return;
    }
    const isClosed = steps.some((step) => step.startsWith('closePath'));
    const shape = !isClosed ? 'cross' : points.length === 3 ? 'triangle' : 'diamond';
    add(
      shape,
      ink,
      points.map(([x]) => x),
      points.map(([, y]) => y),
    );
  });
  screen.rects.forEach(({ x, y, width, height }, i) => {
    const ink = screen.rectInks[i] as string;
    if (ink !== MINIMAP_INK.edge) add('square', ink, [x, x + width], [y, y + height]);
  });
  return { marks, screen };
}

describe('the marks of the minimap', () => {
  it('have a shape for each kind of thing (AC-RAD-002.3)', () => {
    const state = missionOn(...ROWS);
    createUnit(state, 'mainTank', 'blue', 5, 5);
    createUnit(state, 'mainTank', 'red', 10, 6);
    createUnit(state, 'nipper', 'wildlife', 15, 7);
    placeBuilding(state, 'fuelPlant', 'blue', 20, 3, FINISHED);
    look(state);
    rememberBuildings(state);
    const found = draw(state).marks.map(({ shape, ink, x, y }) => [
      shape,
      ink,
      Math.round(x),
      Math.round(y),
    ]);
    expect(found).toHaveLength(4);
    expect(found).toContainEqual(['circle', MINIMAP_INK.units.blue, 50, 50]);
    expect(found).toContainEqual(['cross', MINIMAP_INK.units.wildlife, 150, 70]);
    expect(found).toContainEqual(['square', MINIMAP_INK.buildings.blue, 210, 40]);
    const triangle = found.find(([shape]) => shape === 'triangle');
    expect(triangle?.slice(1, 3)).toEqual([MINIMAP_INK.units.red, 100]);
  });

  it('show workers who are with Shinsei round with a dark middle, and not as an enemy (AC-RAD-002.3)', () => {
    const state = missionOn(...ROWS);
    const workers: Unit = createUnit(state, 'workers', 'green', 10, 7);
    look(state);
    /** How many dark discs lie over the marks. */
    const holes = () => {
      const { marks, screen } = draw(state);
      expect(marks.map(({ shape }) => shape)).toEqual(['circle']);
      const discs = screen.shapes.filter(({ steps }) => steps.some((one) => one.startsWith('arc')));
      return new Set(discs.map(({ steps }) => steps.join())).size - 1;
    };
    expect(holes()).toBe(1);
    workers.faction = 'blue';
    expect(holes()).toBe(0);
  });

  it('show each enemy in its own colour (D-53.9)', () => {
    const state = missionOn(...ROWS);
    createUnit(state, 'mainTank', 'green', 10, 7);
    placeBuilding(state, 'fuelPlant', 'green', 20, 3, FINISHED);
    look(state);
    rememberBuildings(state);
    const found = draw(state).marks.map(({ shape, ink }) => [shape, ink]);
    expect(found).toHaveLength(2);
    expect(found).toContainEqual(['triangle', MINIMAP_INK.units.green]);
    expect(found).toContainEqual(['square', MINIMAP_INK.buildings.green]);
    const { green, ...others } = MINIMAP_INK.units;
    expect(Object.values(others)).not.toContain(green);
  });

  it("tell an enemy's building from the player's by a dark middle (AC-RAD-002.3)", () => {
    /** The dark squares that lie on a building, and not under it. */
    const holes = (faction: 'blue' | 'red') => {
      const state = missionOn(...ROWS);
      placeBuilding(state, 'fuelPlant', faction, 20, 3, FINISHED);
      look(state);
      rememberBuildings(state);
      const { screen } = draw(state, { scale: 3 });
      const body = screen.rectInks.indexOf(MINIMAP_INK.buildings[faction]);
      expect(body).toBeGreaterThanOrEqual(0);
      return screen.rectInks.slice(body + 1).filter((ink) => ink === MINIMAP_INK.edge).length;
    };
    expect(holes('blue')).toBe(0);
    expect(holes('red')).toBe(1);
  });

  it('show a ruin as an outline, once its place is known, and under what is remembered there', () => {
    const state = missionOn(...ROWS);
    const office = placeBuilding(state, 'headOffice', 'green', 20, 3, FINISHED);
    look(state);
    rememberBuildings(state);
    state.ruins.push({ type: 'headOffice', faction: 'green', x: 20, y: 3 });
    const { screen } = draw(state);
    const body = screen.rectInks.indexOf(MINIMAP_INK.buildings.green);
    expect(body).toBeGreaterThan(0);
    // The two lines of the ruin come before the building, and stay inside its edge.
    const edge = screen.rects[body - 1];
    for (const ruin of screen.rects.slice(0, body - 1)) {
      expect(ruin.x - 1.75).toBeGreaterThanOrEqual(edge?.x ?? Infinity);
      expect(ruin.width + 3.5).toBeLessThanOrEqual(edge?.width ?? 0);
    }

    state.buildings.splice(state.buildings.indexOf(office), 1);
    rememberBuildings(state);
    const rects = draw(state).screen.rects;
    expect(rects).toHaveLength(2);
    expect(rects[0]?.width).toBeGreaterThan(35);

    state.vision.blue.revealed.fill(false);
    expect(draw(state).screen.rects).toHaveLength(0);
    expect(draw(state, { fogHidden: true }).screen.rects).toHaveLength(2);
    // Shot from a street corner, only its near corner was ever seen.
    state.vision.blue.revealed[tileIndex(state.map, 23, 6)] = true;
    expect(draw(state).screen.rects).toHaveLength(2);
  });

  it('are at least 4 pixels wide, also where a tile is smaller (AC-RAD-002.3)', () => {
    const state = missionOn(...ROWS);
    createUnit(state, 'mainTank', 'blue', 5, 5);
    createUnit(state, 'mainTank', 'red', 10, 6);
    createUnit(state, 'nipper', 'wildlife', 15, 7);
    placeBuilding(state, 'wall', 'blue', 20, 3, FINISHED);
    placeBuilding(state, 'wall', 'red', 25, 3, FINISHED);
    look(state);
    rememberBuildings(state);
    withGoal(state, { x: 30, y: 5 });
    for (const scale of [1, 2, 3.2, 8]) {
      const { marks } = draw(state, { scale });
      expect(marks).toHaveLength(6);
      for (const { shape, width, height } of marks) {
        expect(width, `${shape} at ${scale}`).toBeGreaterThanOrEqual(4);
        expect(height, `${shape} at ${scale}`).toBeGreaterThanOrEqual(4);
      }
    }
    // A building that is larger has the size of its tiles.
    expect(draw(state, { scale: 8 }).marks.find(({ shape }) => shape === 'square')?.width).toBe(8);
  });

  it('are sharp on a screen with more pixels', () => {
    const state = missionOn(...ROWS);
    createUnit(state, 'mainTank', 'blue', 5, 5);
    expect(draw(state, { pixelRatio: 3 }).marks).toHaveLength(1);
  });

  it('leave out units and animals out of sight, unless debug hides the fog (AC-RAD-002.2)', () => {
    const state = coveredMissionOn(...ROWS);
    createUnit(state, 'harvester', 'blue', 5.5, 5.5);
    createUnit(state, 'mainTank', 'red', 7.5, 5.5);
    createUnit(state, 'mainTank', 'red', 35.5, 5.5);
    createUnit(state, 'nipper', 'wildlife', 34.5, 5.5);
    look(state);
    const shapes = (fogHidden: boolean) =>
      draw(state, { fogHidden })
        .marks.map(({ shape }) => shape)
        .sort();
    expect(shapes(false)).toEqual(['circle', 'triangle']);
    expect(shapes(true)).toEqual(['circle', 'cross', 'triangle', 'triangle']);
  });

  it("keep an enemy's building as it was last seen (AC-RAD-002.2)", () => {
    const state = coveredMissionOn(...ROWS);
    const scout = createUnit(state, 'harvester', 'blue', 17.5, 5.5);
    placeBuilding(state, 'barracks', 'red', 20, 5, FINISHED);
    placeBuilding(state, 'fuelPlant', 'red', 35, 5, FINISHED);
    look(state);
    rememberBuildings(state);
    scout.x = 3.5;
    look(state);
    // It is gone, but the player doesn't know.
    state.buildings = state.buildings.filter(({ type }) => type !== 'barracks');
    rememberBuildings(state);
    const squares = (fogHidden: boolean) =>
      draw(state, { fogHidden })
        .marks.filter(({ shape }) => shape === 'square')
        .map(({ x }) => Math.floor(x / 10));
    expect(squares(false)).toEqual([21]);
    expect(squares(true)).toEqual([36]);
  });

  it('leave out a calm slab, which passes for a boulder (AC-WLD-003.2)', () => {
    const state = missionOn(...ROWS);
    const slab = createUnit(state, 'slab', 'wildlife', 15, 7);
    expect(draw(state).marks).toEqual([]);
    if (slab.grazing) slab.grazing.mood = 'provoked';
    expect(draw(state).marks).toHaveLength(1);
  });

  it('show nippers that are calm, which are plain to see on the map (AC-RAD-002.2)', () => {
    const state = missionOn(...ROWS);
    createUnit(state, 'nipper', 'wildlife', 15, 7).calm = true;
    expect(draw(state).marks.map(({ shape }) => shape)).toEqual(['cross']);
  });

  it('show every place of the goals to do, on undiscovered ground too (AC-RAD-002.1)', () => {
    const state = coveredMissionOn(...ROWS);
    withGoal(state, { x: 30, y: 5 }, [{ x: 20, y: 8 }]);
    const diamonds = draw(state).marks;
    expect(diamonds.every(({ shape }) => shape === 'diamond')).toBe(true);
    expect(diamonds.map(({ x, y }) => [x, y]).sort()).toEqual([
      [200, 80],
      [300, 50],
    ]);
    const [goal] = state.story?.goals ?? [];
    if (goal) goal.done = true;
    expect(draw(state).marks).toEqual([]);
  });
});

function withGoal(
  state: MissionState,
  place: { x: number; y: number },
  otherPlaces: { x: number; y: number }[] = [],
): void {
  const goal = { id: 'one', done: false, count: null, ticksLeft: null, place, otherPlaces };
  state.story = { goals: [goal], endsAt: null } as unknown as NonNullable<MissionState['story']>;
}
