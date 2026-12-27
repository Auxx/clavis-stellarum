import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { CONSTRUCTIBLE_TYPES } from './availability';
import { placeBuilding } from './building';
import { helpsLiving, workingClinics } from './gene-clinic';

const ROWS = ['B'.padEnd(24, '.'), ...Array<string>(13).fill('.'.repeat(24))];

/** Green's clinic on 6..7 x 5..6, with a plant that covers its need. */
function setUp() {
  const state = missionOn(...ROWS);
  const clinic = placeBuilding(state, 'geneClinic', 'green', 6, 5, { finished: true });
  placeBuilding(state, 'fuelPlant', 'green', 20, 10, { finished: true });
  return { state, clinic };
}

describe('the gene clinic (REQ-BLD-009)', () => {
  it('can not be constructed', () => {
    expect(CONSTRUCTIBLE_TYPES).not.toContain('geneClinic');
  });

  it("helps only as green's", () => {
    expect(helpsLiving({ type: 'geneClinic', faction: 'green' })).toBe(true);
    for (const faction of ['blue', 'red'] as const) {
      expect(helpsLiving({ type: 'geneClinic', faction })).toBe(false);
    }
    expect(helpsLiving({ type: 'broadcastTower', faction: 'green' })).toBe(false);
  });

  it('can be hijacked, and then helps nobody (AC-BLD-009.4)', () => {
    const { state, clinic } = setUp();
    expect(workingClinics(state)).toEqual([clinic]);
    placeBuilding(state, 'fuelPlant', 'blue', 16, 10, { finished: true });
    const bot = createUnit(state, 'repairBot', 'blue', 5.4, 5.5);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: clinic.id }]);
    runTicks(state, secondsToTicks(VALUES.hijack.time) + 1);
    expect(clinic.faction).toBe('blue');
    expect(workingClinics(state)).toEqual([]);
    // Neither the old owner's living units nor the new one's get anything from it.
    const beast = createUnit(state, 'tamedBeast', 'green', 9.5, 5.5);
    const rifles = createUnit(state, 'rifleInfantry', 'blue', 5.5, 12.5);
    beast.health = rifles.health = 50;
    tick(state);
    expect(beast.health).toBe(50);
    expect(rifles.health).toBe(50);
  });
});
