import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { orderAttack } from '../combat/attack';
import { tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { createUnit, isCalm } from '../units/unit';
import { VALUES } from '../values';
import { sendPack } from './packs';

const OPEN = Array.from({ length: 21 }, (_, y) =>
  Array.from({ length: 40 }, (_, x) => {
    if (x === 0 && y === 0) return 'B';
    return x === 3 && y === 10 ? 'n' : '.';
  }).join(''),
);

describe('tamed beasts and wildlife (AC-UNT-015.3)', () => {
  it('has a pack go for a beast, and the two bite each other', () => {
    const state = missionOn(...OPEN);
    const beast = createUnit(state, 'tamedBeast', 'green', 15.5, 10.5);
    const pack = sendPack(state, { x: 3, y: 10 }, 4);
    const nippers = state.units.filter(({ type }) => type === 'nipper');
    expect(pack.targetId).toBe(beast.id);
    runTicks(state, secondsToTicks(20));
    expect(beast.health).toBeLessThan(VALUES.units.tamedBeast.health);
    expect(nippers.some(({ health }) => health <= 0)).toBe(true);
  });

  it('has nippers get near enough to bite a chimera', () => {
    const state = missionOn(...OPEN);
    const chimera = createUnit(state, 'chimera', 'green', 15.5, 10.5);
    sendPack(state, { x: 3, y: 10 }, 4);
    runTicks(state, secondsToTicks(20));
    expect(chimera.health).toBeLessThan(VALUES.units.chimera.health);
    expect(state.units).toEqual([chimera]);
  });

  it('has a beast leave a calm slab alone, just beyond where it would provoke it', () => {
    const state = missionOn(...OPEN);
    const slab = createUnit(state, 'slab', 'wildlife', 20.5, 10.5);
    const near = VALUES.slabs.provokeRange + 0.1;
    const beast = createUnit(state, 'tamedBeast', 'green', 20.5 - near, 10.5);
    for (let i = 0; i < secondsToTicks(10); i++) {
      tick(state);
      expect(isCalm(slab)).toBe(true);
      expect(beast.targetId).toBeNull();
    }
    expect(beast.x).toBe(20.5 - near);
  });

  it('has a beast fight a slab that is provoked', () => {
    const state = missionOn(...OPEN);
    const slab = createUnit(state, 'slab', 'wildlife', 20.5, 10.5);
    // Coming this near provokes a slab, as with every unit (AC-WLD-003.1).
    const beast = createUnit(state, 'tamedBeast', 'green', 19.4, 10.5);
    tick(state);
    // A slab reaches farther, so the beast has to go nearer, as raiders and guards do.
    orderAttack(state, beast, slab);
    runTicks(state, secondsToTicks(4));
    expect(isCalm(slab)).toBe(false);
    expect(slab.health).toBeLessThan(VALUES.units.slab.health);
    expect(beast.health).toBeLessThan(VALUES.units.tamedBeast.health);
  });
});
