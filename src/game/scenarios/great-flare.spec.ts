import { describe, expect, it } from 'vitest';
import { flareStatus, isFlareOn } from '../economy/flares';
import { factionFuel, turretsActive } from '../economy/fuel';
import { overchargeRefusal } from '../economy/overcharge';
import { createMission } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { DEV_SCENARIOS } from './dev-scenarios';
import { GREAT_FLARE } from './great-flare';

/** Both sides that have gun turrets there. */
const SIDES = ['blue', 'green'] as const;

describe('the great flare scenario', () => {
  it('is in the list of play tests', () => {
    expect(DEV_SCENARIOS['greatFlare']).toBe(GREAT_FLARE);
  });

  it('has gun turrets on both sides with fuel to spare, a full bank and a deployed mech', () => {
    const state = createMission({ scenario: GREAT_FLARE, seed: 1 });
    for (const side of SIDES) {
      const { production, need } = factionFuel(state, side);
      expect(production).toBeGreaterThan(need);
      expect(
        state.buildings.some(({ type, faction }) => type === 'gunTurret' && faction === side),
      ).toBe(true);
    }
    const bank = state.buildings.find(({ type }) => type === 'capacitorBank');
    expect(bank && overchargeRefusal(state, bank)).toBeNull();
    expect(GREAT_FLARE.units.some(({ type, deployed }) => type === 'mech' && deployed)).toBe(true);
    expect(state.flaresHurtUnits).toBe(true);
    expect(state.map.objects.length).toBeGreaterThan(0);
  });

  it('has a great flare that is announced at once and turns off the turrets of both, again and again', () => {
    const state = createMission({ scenario: GREAT_FLARE, seed: 1 });
    runScenario(state, GREAT_FLARE, 1);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 60, strength: 'great' });
    for (let round = 0; round < 2; round++) {
      let ticks = 0;
      const wait = () => {
        if (++ticks > 6000) throw new Error('nothing happens');
        runScenario(state, GREAT_FLARE, 1);
      };
      while (!isFlareOn(state)) wait();
      expect(state.flare?.strength).toBe('great');
      for (const side of SIDES) expect(turretsActive(factionFuel(state, side))).toBe(false);
      while (isFlareOn(state)) wait();
      for (const side of SIDES) expect(turretsActive(factionFuel(state, side))).toBe(true);
      expect(flareStatus(state)).toEqual({ phase: 'later', seconds: 90, strength: 'great' });
    }
  });
});
