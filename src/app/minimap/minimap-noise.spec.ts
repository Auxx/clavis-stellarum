import { placeBuilding } from '../../game/buildings/building';
import { bringFlareForward } from '../../game/economy/flares';
import { missionOn } from '../../game/testing/units';
import { fakeCanvas, fakeCanvasFactory } from '../render/testing/fake-canvas';
import { MinimapNoise, NOISE_MS, noSignalReason } from './minimap-noise';

const ROWS = Array.from({ length: 8 }, (_, y) => (y === 0 ? `B${'.'.repeat(19)}` : '.'.repeat(20)));

describe('why there is no signal (AC-RAD-002.5)', () => {
  it('is a flare or a lack of fuel, and nothing while a radar works', () => {
    const state = missionOn(...ROWS);
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 0, 2, { finished: true });
    placeBuilding(state, 'radar', 'blue', 5, 2, { finished: true });
    expect(noSignalReason(state, 'blue')).toBeUndefined();
    plant.finished = false;
    expect(noSignalReason(state, 'blue')).toBe('fuel');
    // A flare takes fuel too, so it is what the player should know.
    bringFlareForward(state, 0);
    expect(noSignalReason(state, 'blue')).toBe('flare');
    plant.finished = true;
    expect(noSignalReason(state, 'blue')).toBe('flare');
    bringFlareForward(state, 0, 'great');
    expect(noSignalReason(state, 'blue')).toBe('greatFlare');
  });
});

describe('the noise (AC-RAD-002.5)', () => {
  function setUp() {
    const screen = fakeCanvas(900, 600);
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const noise = new MinimapNoise(fakeCanvasFactory);
    const draw = (elapsedMs: number, still = false, fresh = false) => {
      screen.images.length = 0;
      noise.draw(context, 300, 200, 3, elapsedMs, still, fresh);
      return screen.images.map(({ x, y }) => [x, y]);
    };
    return { screen, draw };
  }

  it('covers all of the minimap', () => {
    const { screen, draw } = setUp();
    for (let time = 0; time < 5; time++) {
      expect(draw(NOISE_MS).length).toBeGreaterThan(0);
      const covers = (x: number, y: number) =>
        screen.images.some(({ x: left, y: top, source }) => {
          const { width, height } = source as HTMLCanvasElement;
          return x >= left && x < left + width && y >= top && y < top + height;
        });
      for (const [x, y] of [
        [0, 0],
        [299, 0],
        [150, 100],
        [0, 199],
        [299, 199],
      ] as const) {
        expect(covers(x, y), `${x}, ${y}`).toBe(true);
      }
    }
    expect(screen.images[0]?.transform).toEqual([3, 0, 0, 3, 0, 0]);
  });

  it('moves a few times a second', () => {
    const { draw } = setUp();
    const first = draw(0, false, true);
    expect(draw(NOISE_MS / 2)).toEqual([]);
    const second = draw(NOISE_MS / 2);
    expect(second.length).toBeGreaterThan(0);
    expect(second).not.toEqual(first);
  });

  it('stands still with less motion, and is drawn again only when it has to be', () => {
    const { draw } = setUp();
    const first = draw(0, true, true);
    expect(first.length).toBeGreaterThan(0);
    expect(draw(NOISE_MS * 5, true)).toEqual([]);
    expect(draw(0, true, true)).toEqual(first);
  });
});
