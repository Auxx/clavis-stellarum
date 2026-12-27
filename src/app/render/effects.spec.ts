import type { MissionEvent, UnitDestroyed } from '../../game/events';
import type { Faction } from '../../game/faction';
import { createMission, type MissionState } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import type { UnitType } from '../../game/values';
import { drawExplosions, type Explosion, Explosions } from './effects';
import { fakeCanvas } from './testing/fake-canvas';

// The middle of the screen is (10, 10), at 20 pixels per tile.
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 400, height: 300 } };

function destroyed(unitType: UnitType = 'mainTank', x = 12, y = 9): UnitDestroyed {
  return { type: 'destroyed', kind: 'unit', id: 1, unitType, faction: 'red', x, y };
}

/** A mission after a tick with these events. Blue sees all of it, unless it is covered. */
function after(events: MissionEvent[], uncovered = true): MissionState {
  const state = createMission({ scenario: { ...TEST_MISSION, units: [], uncovered }, seed: 1 });
  state.events = events;
  return state;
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

const LANDED: MissionEvent = {
  type: 'shellLanded',
  weapon: 'artillery',
  faction: 'red',
  shooterId: 1,
  hitIds: [],
  x: 12,
  y: 9,
};

const typeOf = ({ event }: Explosion) => (event.type === 'destroyed' ? event.unitType : event.type);

function exploding(...events: MissionEvent[]): Explosions {
  const explosions = new Explosions();
  explosions.record(after(events), 'blue');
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
    expect(explosions.current.map(typeOf)).toEqual(['harvester', 'mainTank']);
  });

  it("shows no enemy's out of sight, such as one that a flare destroyed, unless the fog is hidden", () => {
    const count = (faction: Faction, fogHidden = false) => {
      const explosions = new Explosions();
      explosions.record(after([{ ...destroyed(), faction }], false), 'blue', fogHidden);
      return explosions.current.length;
    };
    expect(count('red')).toBe(0);
    expect(count('red', true)).toBe(1);
    expect(count('blue')).toBe(1);
  });

  it('shows each one for a moment, counted from the first frame that shows it', () => {
    const explosions = new Explosions();
    explosions.record(after([destroyed()]), 'blue');
    // A slow frame before the first drawing doesn't use up its time.
    explosions.update(1000);
    expect(explosions.current.map(({ ageMs }) => ageMs)).toEqual([0]);
    explosions.record(after([destroyed('harvester')]), 'blue');
    explosions.update(300);
    expect(explosions.current.map(({ ageMs }) => ageMs)).toEqual([300, 0]);
    explosions.update(300);
    expect(explosions.current.map(typeOf)).toEqual(['harvester']);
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

  it('is as large for a capacitor bank as its damage reaches, and lasts longer (AC-BLD-008.9)', () => {
    const explosions = exploding({ type: 'exploded', id: 1, faction: 'blue', x: 12, y: 9 });
    explosions.update(600);
    expect(explosions.current.map(typeOf)).toEqual(['exploded']);
    explosions.update(299);
    // Half the bank and 2.5 tiles beyond its edge, at 20 pixels to a tile.
    expect(Math.max(...circles(explosions).map(({ radius }) => radius))).toBeCloseTo(70, 0);
    explosions.update(1);
    expect(explosions.current).toEqual([]);
  });

  it('shows where a shell lands, as large as what it hits, if the player sees the place (AC-UNT-012.6)', () => {
    const explosions = exploding(LANDED);
    explosions.update(599);
    expect(Math.max(...circles(explosions).map(({ radius }) => radius))).toBeCloseTo(25, 0);
    const covered = new Explosions();
    covered.record(after([LANDED], false), 'blue');
    expect(covered.current).toEqual([]);
    covered.record(after([LANDED], false), 'blue', true);
    expect(covered.current).toHaveLength(1);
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
