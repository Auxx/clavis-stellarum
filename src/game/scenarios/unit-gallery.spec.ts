import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../faction';
import { TileKind, tileAt } from '../map/map-data';
import { TEST_MAP } from '../map/test-map';
import { createMission } from '../mission';
import { UNIT_TYPES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { UNIT_GALLERY } from './unit-gallery';

describe('the unit gallery', () => {
  const state = createMission({ scenario: UNIT_GALLERY, seed: 1 });

  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[UNIT_GALLERY.name]).toBe(UNIT_GALLERY);
  });

  it('has every unit type of both factions, once each', () => {
    const pairs = state.units.map((unit) => `${unit.faction} ${unit.type}`).sort();
    const expected = FACTIONS.flatMap((faction) => UNIT_TYPES.map((type) => `${faction} ${type}`));
    expect(pairs).toEqual(expected.sort());
  });

  it('stands them on free ground, at least two tiles apart', () => {
    for (const unit of state.units) {
      expect(tileAt(state.map, Math.floor(unit.x), Math.floor(unit.y))).toBe(TileKind.Ground);
    }
    for (const a of state.units) {
      for (const b of state.units) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('uses the test map', () => {
    expect(UNIT_GALLERY.map).toBe(TEST_MAP);
  });

  it('shows all of it to the player (D-27.8)', () => {
    const shown = createMission({ scenario: UNIT_GALLERY, seed: 1 });
    expect(shown.vision.blue.watchers.every((count) => count > 0)).toBe(true);
  });
});
