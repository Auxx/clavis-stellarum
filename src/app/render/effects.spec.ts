import type { MissionEvent, UnitDestroyed } from '../../game/events';
import type { UnitType } from '../../game/values';
import { drawExplosions, Explosions } from './effects';
import { fakeCanvas } from './testing/fake-canvas';

// The middle of the screen is (10, 10), at 20 pixels per tile.
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 400, height: 300 } };

function destroyed(unitType: UnitType = 'mainTank', x = 12, y = 9): UnitDestroyed {
  return { type: 'destroyed', kind: 'unit', id: 1, unitType, faction: 'red', x, y };
}

/** The circles drawn for the explosions, with their places and radii in CSS pixels. */
function circles(explosions: Explosions, pixelRatio = 1) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawExplosions(context, explosions.current, camera, pixelRatio);
  return screen.shapes.map(({ steps, transform, alpha }) => {
    const [, x = 0, y = 0, radius = 0] = (steps[0] ?? '').split(' ').map(Number);
    return { x, y, radius, transform, alpha };
  });
}

function exploding(...events: MissionEvent[]): Explosions {
  const explosions = new Explosions();
  explosions.record(events);
  explosions.update(0);
  return explosions;
}

describe('Explosions', () => {
  it('takes the destroyed units from the events of a tick, and nothing else', () => {
    const explosions = exploding(
      destroyed('harvester'),
      {
        type: 'destroyed',
        kind: 'building',
        id: 3,
        buildingType: 'barracks',
        faction: 'red',
        x: 1,
        y: 1,
      },
      destroyed('mainTank'),
    );
    expect(explosions.current.map(({ event }) => event.unitType)).toEqual([
      'harvester',
      'mainTank',
    ]);
  });

  it('shows each one for a moment, counted from the first frame that shows it', () => {
    const explosions = new Explosions();
    explosions.record([destroyed()]);
    // A slow frame before the first drawing doesn't use up its time.
    explosions.update(1000);
    expect(explosions.current.map(({ ageMs }) => ageMs)).toEqual([0]);
    explosions.record([destroyed('harvester')]);
    explosions.update(300);
    expect(explosions.current.map(({ ageMs }) => ageMs)).toEqual([300, 0]);
    explosions.update(300);
    expect(explosions.current.map(({ event }) => event.unitType)).toEqual(['harvester']);
    explosions.update(1000);
    expect(explosions.current).toEqual([]);
  });
});

describe('drawExplosions (AC-UNT-006.1)', () => {
  it('draws where the unit was destroyed, in CSS pixels', () => {
    const drawn = circles(exploding(destroyed()), 2);
    expect(drawn.length).toBeGreaterThan(0);
    for (const circle of drawn) {
      // Two tiles right of and one above the middle of the screen.
      expect(circle).toMatchObject({ x: 240, y: 130, transform: [2, 0, 0, 2, 0, 0] });
    }
  });

  it('is larger for a larger unit', () => {
    const radius = (unitType: UnitType) =>
      Math.max(...circles(exploding(destroyed(unitType))).map(({ radius }) => radius));
    expect(radius('rifleInfantry')).toBeGreaterThan(0);
    expect(radius('rocketInfantry')).toBe(radius('rifleInfantry'));
    expect(radius('mainTank')).toBeGreaterThan(radius('rifleInfantry'));
    expect(radius('harvester')).toBeGreaterThan(radius('mainTank'));
    expect(radius('mobileCamp')).toBeGreaterThan(radius('harvester'));
  });

  it('grows and fades as it gets older', () => {
    const explosions = exploding(destroyed());
    const [young] = circles(explosions);
    explosions.update(400);
    const [old] = circles(explosions);
    expect(old?.radius).toBeGreaterThan(young?.radius ?? Infinity);
    expect(old?.alpha).toBeLessThan(young?.alpha ?? 0);
  });

  it('draws nothing for one that is off the screen', () => {
    expect(circles(exploding(destroyed('mainTank', 40, 10)))).toEqual([]);
    expect(circles(exploding(destroyed('mainTank', 10, -10)))).toEqual([]);
  });
});
