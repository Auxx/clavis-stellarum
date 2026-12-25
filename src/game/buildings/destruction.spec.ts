import { describe, expect, it } from 'vitest';
import { damageBuilding } from '../combat/damage';
import { tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { placeBuilding } from './building';

const OPEN = ['B........', '.........', '.........', '........R'];

describe('destroying buildings (AC-BLD-004.1)', () => {
  it('removes a building at zero health at the end of the tick and frees its tiles', () => {
    for (const finished of [true, false]) {
      const state = missionOn(...OPEN);
      const barracks = placeBuilding(state, 'barracks', 'red', 2, 1, { finished });
      const turret = placeBuilding(state, 'gunTurret', 'red', 4, 1, { finished });
      while (barracks.health > 0) damageBuilding(state, 'mainTank', 'blue', barracks);
      // Nothing goes before the end of the tick, so all of the tick's shots count.
      expect(state.buildings).toEqual([barracks, turret]);
      expect(isBlocked(state.blocked, 2, 1)).toBe(true);
      const { version } = state.blocked;

      tick(state);
      expect(state.buildings).toEqual([turret]);
      for (const [x, y] of [
        [2, 1],
        [3, 1],
        [2, 2],
        [3, 2],
      ] as const) {
        expect(isBlocked(state.blocked, x, y)).toBe(false);
      }
      expect(isBlocked(state.blocked, 4, 1)).toBe(true);
      expect(state.blocked.version).toBeGreaterThan(version);
    }
  });

  it('records what was destroyed and where, for that tick only', () => {
    const state = missionOn(...OPEN);
    const { id } = placeBuilding(state, 'substrateRefinery', 'red', 2, 1, { finished: true });
    const { id: secondId } = placeBuilding(state, 'gunTurret', 'blue', 6, 1, { finished: true });
    tick(state);
    expect(state.events).toEqual([]);
    for (const building of state.buildings) building.health = 0;
    tick(state);
    expect(state.events).toEqual([
      {
        type: 'destroyed',
        kind: 'building',
        id,
        buildingType: 'substrateRefinery',
        faction: 'red',
        x: 3.5,
        y: 2,
      },
      {
        type: 'destroyed',
        kind: 'building',
        id: secondId,
        buildingType: 'gunTurret',
        faction: 'blue',
        x: 6.5,
        y: 1.5,
      },
    ]);
    tick(state);
    expect(state.events).toEqual([]);
  });

  it('leaves a damaged building standing, and the grid as it was', () => {
    const state = missionOn(...OPEN);
    const barracks = placeBuilding(state, 'barracks', 'red', 2, 1, { finished: true });
    const { version } = state.blocked;
    barracks.health = 0.5;
    tick(state);
    expect(state.buildings).toEqual([barracks]);
    expect(state.blocked.version).toBe(version);
  });
});
