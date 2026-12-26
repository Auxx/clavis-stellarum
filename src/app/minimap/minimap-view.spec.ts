import type { MissionEvent } from '../../game/events';
import { secondsToTicks } from '../../game/clock';
import { MINIMAP_INK } from '../render/palette';
import type { Camera } from '../render/camera';
import { fakeCanvas } from '../render/testing/fake-canvas';
import { drawRings, drawViewFrame, MinimapRings } from './minimap-view';

const MAP = { width: 100, height: 50 };

function contextOf(screen = fakeCanvas()) {
  return { screen, context: screen.canvas.getContext('2d') as CanvasRenderingContext2D };
}

describe('the frame of the view (AC-RAD-002.1)', () => {
  /** Where the frame is, in tiles, on a minimap with 4 pixels for a tile. */
  function frameOf(camera: Camera, pixelRatio = 1) {
    const { screen, context } = contextOf();
    drawViewFrame(context, camera, MAP, 4, pixelRatio);
    // A dark line under a light one.
    expect(screen.rects).toHaveLength(2);
    const [under, line] = screen.rects;
    expect(under).toEqual(line);
    expect(line?.transform).toEqual([pixelRatio, 0, 0, pixelRatio, 0, 0]);
    const { x = 0, y = 0, width = 0, height = 0 } = line ?? {};
    return { left: x / 4, top: y / 4, right: (x + width) / 4, bottom: (y + height) / 4 };
  }
  const viewport = { width: 400, height: 200 };

  it('is what the screen shows', () => {
    const frame = frameOf({ centre: { x: 50, y: 25 }, zoom: 20, viewport }, 2);
    expect(frame).toEqual({ left: 40, top: 20, right: 60, bottom: 30 });
  });

  it('leaves out what is under the top bar', () => {
    const covered = { ...viewport, top: 60 };
    const frame = frameOf({ centre: { x: 50, y: 25 }, zoom: 20, viewport: covered });
    expect(frame).toEqual({ left: 40, top: 23, right: 60, bottom: 30 });
  });

  it('stays whole at the edges of the map', () => {
    const line = 0.5;
    const topLeft = frameOf({ centre: { x: 10, y: 5 }, zoom: 20, viewport });
    expect(topLeft.left).toBeGreaterThan(0);
    expect(topLeft.left).toBeLessThan(line);
    expect(topLeft.top).toBeGreaterThan(0);
    expect(topLeft.top).toBeLessThan(line);
    expect(topLeft).toMatchObject({ right: 20, bottom: 10 });
    const bottomRight = frameOf({ centre: { x: 90, y: 45 }, zoom: 20, viewport });
    expect(bottomRight).toMatchObject({ left: 80, top: 40 });
    expect(bottomRight.right).toBeLessThan(100);
    expect(bottomRight.right).toBeGreaterThan(100 - line);
    expect(bottomRight.bottom).toBeLessThan(50);
    expect(bottomRight.bottom).toBeGreaterThan(50 - line);
  });

  it('goes round the whole map when all of it is in view', () => {
    // Zoomed out so far that there is room beside the map.
    const { left, top, right, bottom } = frameOf({
      centre: { x: 50, y: 25 },
      zoom: 2,
      viewport,
    });
    expect(left).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(0);
    expect(right).toBeLessThan(100);
    expect(bottom).toBeLessThan(50);
    expect(right - left).toBeGreaterThan(99);
    expect(bottom - top).toBeGreaterThan(49);
  });
});

describe('the rings of alerts (AC-RAD-002.4)', () => {
  const attack = (faction: 'blue' | 'red' = 'blue', x = 20): MissionEvent => ({
    type: 'underAttack',
    kind: 'unit',
    id: 1,
    unitType: 'mainTank',
    faction,
    x,
    y: 10,
  });

  /** The rings that show at a time, by their places, with how large each is. */
  function ringsAt(rings: MinimapRings, time: number, lessMotion = false) {
    const { screen, context } = contextOf();
    drawRings(context, rings.current, time, 4, 1, lessMotion);
    return screen.shapes.flatMap(({ steps }, i) => {
      if (screen.shapeInks[i] !== MINIMAP_INK.ring) return [];
      const [x, y, radius] = (steps[0] ?? '').split(' ').slice(1).map(Number);
      return [{ x, y, radius }];
    });
  }

  it('ring at the place of the attack for 6 seconds of the mission', () => {
    const rings = new MinimapRings('blue');
    rings.record({ events: [attack()], tick: 100 });
    expect(ringsAt(rings, 100)).toMatchObject([{ x: 80, y: 40 }]);
    const end = 100 + secondsToTicks(6);
    expect(ringsAt(rings, end - 0.1)).toHaveLength(1);
    expect(ringsAt(rings, end)).toHaveLength(0);
  });

  it('are forgotten after that', () => {
    const rings = new MinimapRings('blue');
    rings.record({ events: [attack()], tick: 100 });
    rings.record({ events: [attack('blue', 30)], tick: 160 });
    rings.record({ events: [], tick: 219 });
    expect(rings.current).toHaveLength(2);
    rings.record({ events: [], tick: 220 });
    expect(rings.current).toMatchObject([{ x: 30 }]);
  });

  it('are only for what is attacked of the player', () => {
    const rings = new MinimapRings('blue');
    const noField: MissionEvent = { type: 'noFieldLeft', id: 2, faction: 'blue', x: 1, y: 1 };
    rings.record({ events: [attack('red'), noField], tick: 1 });
    expect(rings.current).toEqual([]);
  });

  it('grow again and again, and are still with less motion', () => {
    const rings = new MinimapRings('blue');
    rings.record({ events: [attack()], tick: 0 });
    const radii = (lessMotion: boolean) =>
      [0, 6, 12, 18].map((time) => ringsAt(rings, time, lessMotion)[0]?.radius ?? 0);
    const [first = 0, second = 0, third = 0, again = 0] = radii(false);
    expect(second).toBeGreaterThan(first);
    expect(third).toBeGreaterThan(second);
    expect(again).toBe(first);
    expect(new Set(radii(true)).size).toBe(1);
  });
});
