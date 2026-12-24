import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { FACTIONS } from '../faction';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { isOnFreeTile } from '../testing/units';
import { isCalm } from '../units/unit';
import { DEV_SCENARIOS } from './dev-scenarios';
import { WILDLIFE } from './wildlife';

const start = () => createMission({ scenario: WILDLIFE, seed: 1 });

describe('the wildlife scenario', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[WILDLIFE.name]).toBe(WILDLIFE);
  });

  it('has units of both factions on free tiles, which leave each other alone', () => {
    const state = start();
    for (const faction of FACTIONS) {
      expect(state.units.some((unit) => unit.faction === faction)).toBe(true);
    }
    expect(state.units.every((unit) => isOnFreeTile(state, unit))).toBe(true);
    runScenario(state, WILDLIFE, secondsToTicks(2));
    expect(state.units.every(({ targetId }) => targetId === null)).toBe(true);
  });

  it('has a slab of the wildlife, which is calm', () => {
    const slabs = start().units.filter(({ type }) => type === 'slab');
    expect(slabs).toHaveLength(1);
    expect(slabs[0]?.faction).toBe('wildlife');
    expect(slabs.every(isCalm)).toBe(true);
  });

  it('sends packs of 4, 5 and 6 in turn, from both nests', () => {
    const state = start();
    const sizes: number[] = [];
    const nests = new Set<string>();
    const known = new Set(state.packs);
    runScenario(state, WILDLIFE, secondsToTicks(50), () => {
      for (const pack of state.packs) {
        if (known.has(pack)) continue;
        known.add(pack);
        sizes.push(pack.unitIds.length);
        const first = state.units.find(({ id }) => id === pack.unitIds[0]);
        const nest = state.map.nests.find(
          ({ x, y }) => first && Math.hypot(first.x - x - 0.5, first.y - y - 0.5) < 2,
        );
        nests.add(JSON.stringify(nest));
      }
    });
    expect(sizes).toEqual([4, 5, 6, 4]);
    expect(nests.size).toBe(2);
  });
});
