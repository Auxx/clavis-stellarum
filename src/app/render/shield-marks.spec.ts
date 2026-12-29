import type { ShieldHit } from '../../game/events';
import type { Side } from '../../game/faction';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import { INTERFACE_INK } from './palette';
import { drawShieldHits, drawShields, SHIELD_HIT_MS, ShieldHits } from './shield-marks';
import { fakeCanvas } from './testing/fake-canvas';

const MAP = [`B${'.'.repeat(39)}`, ...Array<string>(19).fill('.'.repeat(40))];
const { strength, reach } = VALUES.shields;
/** 20 pixels to a tile, with (10, 10) in the middle. */
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 200, height: 200 } };

function carrierAt(x: number, y: number, faction: 'blue' | 'red' = 'blue') {
  // Blue has nobody else there, and so sees nothing of a carrier of red's.
  const state = faction === 'red' ? coveredMissionOn(...MAP) : missionOn(...MAP);
  const carrier = createUnit(state, 'shieldCarrier', faction, x, y);
  if (!carrier.shield) throw new Error('no shield');
  return { state, carrier, shield: carrier.shield };
}

function contextOf(screen: ReturnType<typeof fakeCanvas>): CanvasRenderingContext2D {
  return screen.canvas.getContext('2d') as CanvasRenderingContext2D;
}

/** The arcs of the light line of the ring: the place, the radius and both angles of each. */
function ring({ state }: ReturnType<typeof carrierAt>, fogHidden = true) {
  const screen = fakeCanvas();
  drawShields(contextOf(screen), state, 'blue', camera, 0, 1, fogHidden);
  const at = screen.shapeInks.indexOf(INTERFACE_INK.shield);
  return (screen.shapes[at]?.steps ?? [])
    .filter((step) => step.startsWith('arc'))
    .map((step) => {
      const [x = 0, y = 0, radius = 0, from = 0, to = 0] = step.split(' ').slice(1).map(Number);
      return { x, y, radius, from, to };
    });
}

/** The share of the ring that is drawn. */
const drawn = (arcs: ReturnType<typeof ring>) =>
  arcs.reduce((sum, { from, to }) => sum + to - from, 0) / (Math.PI * 2);

describe('the ring of a shield (AC-UNT-017.8)', () => {
  it('is closed at full strength, as far from the carrier as the shield reaches', () => {
    const arcs = ring(carrierAt(12, 9));
    expect(arcs).toHaveLength(1);
    expect(arcs[0]).toMatchObject({ x: 140, y: 80, radius: reach * 20 });
    expect(drawn(arcs)).toBeCloseTo(1);
  });

  it('has gaps that grow with all the strength that goes', () => {
    const test = carrierAt(10, 10);
    let before = 1;
    for (const share of [0.9, 0.5, 0.25, 0.1, 0.02]) {
      test.shield.strength = share * strength;
      const now = drawn(ring(test));
      expect(before - now, `${share}`).toBeGreaterThan(0.05);
      before = now;
    }
  });

  it('shows how far it reaches on all sides, however weak it is', () => {
    const test = carrierAt(10, 10);
    test.shield.strength = 1;
    const arcs = ring(test);
    expect(arcs.length).toBeGreaterThanOrEqual(12);
    arcs.forEach(({ from, to }, i) => {
      // Still long enough to be seen, and the next one follows soon.
      expect((to - from) * reach * 20).toBeGreaterThan(2);
      const next = arcs[i + 1];
      if (next) expect(next.from - to).toBeLessThan(Math.PI / 6);
    });
  });

  it('is gone while the shield is dark', () => {
    const test = carrierAt(10, 10);
    test.shield.darkUntil = 100;
    expect(ring(test)).toEqual([]);
  });

  it('is there while only the ring reaches into the screen, and not farther away', () => {
    expect(ring(carrierAt(17.5, 10))).toHaveLength(1);
    expect(ring(carrierAt(18.5, 10))).toEqual([]);
  });

  it("does not tell of an opponent's carrier out of sight", () => {
    const test = carrierAt(10, 10, 'red');
    expect(ring(test, false)).toEqual([]);
    expect(ring(test, true)).toHaveLength(1);
  });
});

function hit(targetId: number, faction: Side = 'blue'): ShieldHit {
  return { type: 'shieldHit', carrierId: 1, targetId, faction, x: 10, y: 10 };
}

describe('the flash of a hit that a shield stops (AC-UNT-017.8)', () => {
  function flashes(hits: ShieldHits, { state }: ReturnType<typeof carrierAt>, fogHidden = true) {
    const screen = fakeCanvas();
    drawShieldHits(contextOf(screen), state, 'blue', hits, camera, 0, 1, fogHidden);
    return screen.shapes.map(({ steps, alpha }, i) => ({ steps, alpha, ink: screen.shapeInks[i] }));
  }

  it('is a shape with corners round the unit that was hit, unlike the ring of a selected one', () => {
    const test = carrierAt(10, 10);
    const hits = new ShieldHits();
    hits.record([hit(test.carrier.id)]);
    hits.update(0);
    const found = flashes(hits, test);
    expect(found.map(({ ink }) => ink)).toContain(INTERFACE_INK.shieldHit);
    for (const { steps } of found) expect(steps.some((step) => step.startsWith('arc'))).toBe(false);
  });

  it('grows, fades and is soon gone', () => {
    const test = carrierAt(10, 10);
    const hits = new ShieldHits();
    hits.record([hit(test.carrier.id)]);
    // A slow frame before the first drawing doesn't use up its time.
    hits.update(1000);
    const width = (steps: string[] = []) =>
      Math.max(...steps.map((step) => Number(step.split(' ')[1])));
    const [young] = flashes(hits, test);
    hits.update(SHIELD_HIT_MS / 2);
    const [old] = flashes(hits, test);
    expect(width(old?.steps)).toBeGreaterThan(width(young?.steps));
    expect(old?.alpha).toBeLessThan(young?.alpha ?? 0);
    hits.update(SHIELD_HIT_MS / 2);
    expect(flashes(hits, test)).toEqual([]);
    expect(hits.size).toBe(0);
  });

  it('starts anew with the next hit, and is one for each unit', () => {
    const hits = new ShieldHits();
    hits.record([hit(1), hit(1), hit(2)]);
    hits.update(0);
    expect(hits.size).toBe(2);
    hits.update(100);
    hits.record([hit(1)]);
    hits.update(16);
    expect([hits.ageOf(1), hits.ageOf(2)]).toEqual([0, 116]);
  });

  it('is not shown on an enemy out of sight, nor for a unit that is gone', () => {
    const test = carrierAt(10, 10, 'red');
    const hits = new ShieldHits();
    hits.record([hit(test.carrier.id, 'red'), hit(99)]);
    hits.update(0);
    expect(flashes(hits, test, false)).toEqual([]);
    expect(flashes(hits, test, true).length).toBeGreaterThan(0);
  });
});
