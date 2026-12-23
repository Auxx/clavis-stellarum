import { tileIndex } from '../../game/map/map-data';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { look } from '../../game/vision';
import { COVERED_ALPHA, DIMMED_ALPHA, Fog } from './fog';
import { FOG_INK, PALETTE } from './palette';
import { type FakeCanvas, fakeCanvas } from './testing/fake-canvas';

describe('Fog', () => {
  const camera = { centre: { x: 20, y: 6 }, zoom: 10, viewport: { width: 400, height: 120 } };
  const ROWS = [
    `B${'.'.repeat(39)}`,
    ...Array<string>(10).fill('.'.repeat(40)),
    `${'.'.repeat(39)}R`,
  ];

  function setUp(state = coveredMissionOn(...ROWS)) {
    const made: FakeCanvas[] = [];
    const screen = fakeCanvas(400, 120);
    const fog = new Fog((width, height) => {
      const canvas = fakeCanvas(width, height);
      made.push(canvas);
      return canvas.canvas;
    }, 'blue');
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const draw = (pixelRatio = 1) => fog.draw(context, state, camera, pixelRatio);
    /** The colour of the fog on a tile: red, green, blue and how opaque it is. */
    const pixelAt = (x: number, y: number) => {
      const from = tileIndex(state.map, x, y) * 4;
      return made[0]?.pixels().slice(from, from + 4);
    };
    return { state, screen, made, draw, pixelAt };
  }

  it('covers what has not been seen, dims what is out of sight and leaves the rest clear', () => {
    const { state, draw, pixelAt } = setUp();
    const scout = createUnit(state, 'harvester', 'blue', 5.5, 6.5);
    look(state);
    scout.x = 25.5;
    look(state);
    draw();
    expect(pixelAt(25, 6)?.[3]).toBe(0);
    expect(pixelAt(5, 6)).toEqual([...FOG_INK, DIMMED_ALPHA]);
    expect(pixelAt(15, 6)).toEqual([...FOG_INK, COVERED_ALPHA]);
    expect(COVERED_ALPHA).toBe(255);
    expect(DIMMED_ALPHA).toBeLessThan(COVERED_ALPHA);
  });

  it('changes little by little at its edges', () => {
    const { state, draw, pixelAt } = setUp();
    createUnit(state, 'harvester', 'blue', 5.5, 6.5);
    look(state);
    draw();
    // It sees up to the tile at x = 9.
    const row = [7, 8, 9, 10, 11, 12].map((x) => pixelAt(x, 6)?.[3] ?? -1);
    expect(row[0]).toBe(0);
    expect(row.at(-1)).toBe(COVERED_ALPHA);
    expect(row).toEqual([...row].sort((a, b) => a - b));
    expect(new Set(row).size).toBeGreaterThan(3);
  });

  it('is one small canvas with a pixel for each tile, scaled to the size of the map', () => {
    const { screen, made, draw } = setUp();
    draw(2);
    draw(2);
    expect(made).toHaveLength(1);
    expect(made[0]?.canvas).toMatchObject({ width: 40, height: 12 });
    expect(screen.images).toHaveLength(2);
    expect(screen.images[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 400,
      height: 120,
      transform: [2, 0, 0, 2, 0, 0],
    });
  });

  it('follows what the player sees, and nothing that the enemy sees', () => {
    const { state, draw, pixelAt } = setUp();
    draw();
    createUnit(state, 'harvester', 'red', 30.5, 6.5);
    look(state);
    draw();
    expect(pixelAt(30, 6)?.[3]).toBe(COVERED_ALPHA);
    createUnit(state, 'harvester', 'blue', 30.5, 6.5);
    look(state);
    draw();
    expect(pixelAt(30, 6)?.[3]).toBe(0);
  });

  it('has the colour of what is round the map, so that no edge shows (D-27.7)', () => {
    const hex = FOG_INK.map((part) => part.toString(16).padStart(2, '0')).join('');
    expect(`#${hex}`).toBe(PALETTE.outsideMap);
  });

  it('draws nothing when the whole map is in sight', () => {
    const { screen, draw } = setUp(missionOn(...ROWS));
    draw();
    expect(screen.images).toEqual([]);
  });
});
