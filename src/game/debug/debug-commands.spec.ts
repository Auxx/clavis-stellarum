import { describe, expect, it } from 'vitest';
import type { Command } from '../commands';
import { tick } from '../mission';
import { missionOn } from '../testing/units';

const add = (substrate: number, water: number): Command => ({
  type: 'debugAddResources',
  faction: 'blue',
  substrate,
  water,
});

describe('debugAddResources (AC-APP-006.2)', () => {
  function setUp() {
    const state = missionOn('B...........', '...........R');
    state.resources = { blue: { substrate: 5, water: 6 }, red: { substrate: 7, water: 8 } };
    return state;
  }

  it('adds to what the faction has stored, and leaves the other faction alone', () => {
    const state = setUp();
    tick(state, [add(1000, 200)]);
    expect(state.resources).toEqual({
      blue: { substrate: 1005, water: 206 },
      red: { substrate: 7, water: 8 },
    });
  });

  it('leaves the part of a unit of water that the pumps keep (D-25.2)', () => {
    const state = setUp();
    state.pumpedWater = { blue: 0.75, red: 0.5 };
    tick(state, [add(0, 1000)]);
    expect(state.pumpedWater).toEqual({ blue: 0.75, red: 0.5 });
    expect(state.resources.blue).toEqual({ substrate: 5, water: 1006 });
  });

  it('counts twice when it is sent twice in one tick', () => {
    const state = setUp();
    tick(state, [add(1000, 0), add(1000, 0)]);
    expect(state.resources.blue).toEqual({ substrate: 2005, water: 6 });
  });
});
