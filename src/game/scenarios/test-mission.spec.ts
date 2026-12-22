import { describe, expect, it } from 'vitest';
import { createMission } from '../mission';
import { TileKind, tileAt } from '../map/map-data';
import { SCENARIOS } from './scenario';
import { TEST_MISSION } from './test-mission';

describe('the test mission', () => {
  const state = createMission({ scenario: TEST_MISSION, seed: 1 });
  const blue = state.units.filter((unit) => unit.faction === 'blue');

  it('is in the scenario list under its name', () => {
    expect(SCENARIOS[TEST_MISSION.name]).toBe(TEST_MISSION);
  });

  it('starts blue with one mobile camp, two squads of rifle infantry and one main tank (AC-MIS-001.1)', () => {
    const count = (type: string) => blue.filter((unit) => unit.type === type).length;
    expect(state.units).toHaveLength(4);
    expect(blue).toHaveLength(4);
    expect(count('mobileCamp')).toBe(1);
    expect(count('rifleInfantry')).toBe(2);
    expect(count('mainTank')).toBe(1);
  });

  it('puts them on free ground near B, each on its own tile', () => {
    const { blueStart } = state.map;
    const tiles = new Set<string>();
    for (const unit of blue) {
      const x = Math.floor(unit.x);
      const y = Math.floor(unit.y);
      expect(tileAt(state.map, x, y)).toBe(TileKind.Ground);
      expect(Math.abs(x - blueStart.x)).toBeLessThanOrEqual(3);
      expect(Math.abs(y - blueStart.y)).toBeLessThanOrEqual(3);
      tiles.add(`${x},${y}`);
    }
    expect(tiles.size).toBe(blue.length);
  });
});
