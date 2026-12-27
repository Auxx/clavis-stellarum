import { TICK_RATE } from '../../game/clock';
import { ticksBetweenShots } from '../../game/combat/weapons';
import type { ShotFired } from '../../game/events';
import type { WeaponType } from '../../game/values';
import { drawShots, Shots } from './shots';
import { fakeCanvas } from './testing/fake-canvas';
import { MUZZLE } from './unit-sprites';

// The middle of the screen is (10, 10), at 20 pixels per tile.
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 400, height: 300 } };

function fired(weapon: WeaponType = 'rifleInfantry', fromX = 8, toX = 12): ShotFired {
  return {
    type: 'fired',
    weapon,
    faction: 'blue',
    shooterId: 1,
    targetId: 2,
    fromX,
    fromY: 10,
    toX,
    toY: 10,
  };
}

/** The lines drawn for the shots, as their ends in CSS pixels across. */
function lines(shots: Shots, pixelRatio = 1) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawShots(context, shots.current, camera, pixelRatio);
  // Each line is stroked twice, a dark one under it. A trail comes before its rocket, and
  // its own two strokes are what is looked at.
  return screen.shapes
    .filter((_, i) => i % 2 === 1)
    .map(({ steps, transform, alpha }) => {
      const [from = 0, to = 0] = steps.map((step) => Number(step.split(' ')[1]));
      return { from, to, transform, alpha };
    });
}

describe('Shots', () => {
  it('takes the shots from the events of a tick, and nothing else', () => {
    const shots = new Shots();
    shots.record([
      fired(),
      {
        type: 'destroyed',
        kind: 'building',
        id: 3,
        buildingType: 'barracks',
        faction: 'red',
        x: 1,
        y: 1,
      },
      fired('mainTank'),
    ]);
    expect(shots.current.map(({ event }) => event.weapon)).toEqual(['rifleInfantry', 'mainTank']);
  });

  it('leaves out bites, which nothing flies through the air from', () => {
    const shots = new Shots();
    shots.record([fired('nipper'), fired()]);
    expect(shots.current.map(({ event }) => event.weapon)).toEqual(['rifleInfantry']);
  });

  it('keeps that of artillery for its flash only while the player sees where the shell will land', () => {
    const shots = new Shots();
    const seen: number[][] = [];
    const sees = (x: number, y: number) => seen.push([x, y]) > 1;
    shots.record([fired('artillery'), fired('artillery'), fired()], sees);
    // Asked about shells alone, and about the place where they land.
    expect(seen).toEqual([
      [12, 10],
      [12, 10],
    ]);
    expect(shots.current.map(({ event }) => event.weapon)).toEqual(['artillery', 'rifleInfantry']);
    // The shell itself is drawn by `drawShells`.
    shots.update(0);
    expect(lines(shots)).toHaveLength(1);
  });

  it('keeps the shots of several ticks that ran in one frame', () => {
    const shots = new Shots();
    shots.record([fired()]);
    shots.record([fired()]);
    expect(shots.current).toHaveLength(2);
  });

  it('shows each shot for a moment, counted from the first frame that shows it', () => {
    const shots = new Shots();
    shots.record([fired('rocketInfantry'), fired('rifleInfantry')]);
    // A slow frame before the first drawing doesn't use up their time.
    shots.update(1000);
    expect(shots.current.map(({ ageMs }) => ageMs)).toEqual([0, 0]);
    shots.update(150);
    // The tracer is gone, and the trail of the rocket still there.
    expect(shots.current.map(({ event }) => event.weapon)).toEqual(['rocketInfantry']);
    shots.update(500);
    expect(shots.current).toEqual([]);
  });
});

describe('the shots of a scout vehicle', () => {
  it('are gone before its next one, so that they do not pile up', () => {
    const shots = new Shots();
    const tickMs = 1000 / TICK_RATE;
    for (let tick = 0; tick < 200; tick++) {
      if (tick % ticksBetweenShots('scoutVehicle') === 0) shots.record([fired('scoutVehicle')]);
      shots.update(tickMs);
      expect(shots.current.length).toBeLessThanOrEqual(1);
    }
  });
});

describe('drawShots', () => {
  it.each(['rifleInfantry', 'mainTank'] as const)(
    'draws a short tracer that flies from the shooter to the target, for %s',
    (weapon) => {
      const shots = new Shots();
      shots.record([fired(weapon)]);
      const [first] = lines(shots);
      // The shooter is 40 pixels left of the middle, and the target 40 right of it.
      expect(first?.from).toBeCloseTo(160);
      expect(first?.to).toBeGreaterThan(160);
      expect(first?.to).toBeLessThan(200);
      shots.update(16);
      shots.update(90);
      const [later] = lines(shots);
      expect(later?.from).toBeGreaterThan(160);
      expect(later?.to).toBeGreaterThan(first?.to ?? Infinity);
      expect(later?.to).toBeLessThanOrEqual(240);
    },
  );

  it('draws a trail from the shooter for a rocket, which grows and fades', () => {
    const shots = new Shots();
    shots.record([fired('rocketInfantry')]);
    shots.update(16);
    shots.update(50);
    const [first] = lines(shots);
    shots.update(150);
    const [later] = lines(shots);
    expect(first?.from).toBeCloseTo(160);
    expect(later?.from).toBeCloseTo(160);
    expect(later?.to).toBeGreaterThan(first?.to ?? Infinity);
    expect(later?.alpha).toBeLessThan(first?.alpha ?? 0);
  });

  it('draws in CSS pixels on a sharp screen', () => {
    const shots = new Shots();
    shots.record([fired()]);
    expect(lines(shots, 2)[0]?.transform).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it('leaves out shots that are off the screen, but not those that cross it', () => {
    const shots = new Shots();
    shots.record([fired('mainTank', 30, 34)]);
    expect(lines(shots)).toEqual([]);
    shots.record([fired('rocketInfantry', -5, 25)]);
    expect(lines(shots).length).toBeGreaterThan(0);
  });
});

describe('the arc of an arc bot (REQ-UNT-009)', () => {
  /** The points of the first line drawn for a shot, in CSS pixels. */
  function arc(ageMs: number, fromX = 8, toX = 12): { x: number; y: number }[] {
    const shots = new Shots();
    shots.record([fired('arcBot', fromX, toX)]);
    shots.update(16);
    shots.update(ageMs);
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    drawShots(context, shots.current, camera, 1);
    return (screen.shapes[0]?.steps ?? []).map((step) => {
      const [, x, y] = step.split(' ').map(Number);
      return { x: x ?? NaN, y: y ?? NaN };
    });
  }

  it('goes all the way from its prongs to the target at once, with bends to both sides', () => {
    const points = arc(0);
    expect(points[0]?.x).toBeCloseTo(160 + MUZZLE.arcBot.x * 20);
    expect(points.at(-1)).toEqual({ x: 240, y: 150 });
    const beside = points.map(({ y }) => y - 150);
    expect(Math.max(...beside)).toBeGreaterThan(2);
    expect(Math.min(...beside)).toBeLessThan(-2);
  });

  it('leaps to another shape while it shows', () => {
    expect(arc(60)).not.toEqual(arc(0));
  });

  it('is drawn to a target that touches the bot', () => {
    for (const { x, y } of arc(0, 10, 10.2)) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    }
  });

  it('is gone before the next shot of the burst', () => {
    const shots = new Shots();
    shots.record([fired('arcBot')]);
    shots.update(16);
    shots.update((1000 / TICK_RATE) * ticksBetweenShots('arcBot'));
    expect(shots.current).toEqual([]);
  });
});
