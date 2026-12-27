import { describe, expect, it } from 'vitest';
import { flareStatus } from '../economy/flares';
import { factionFuel } from '../economy/fuel';
import { chargeShare, overchargeRefusal, surgeStatus } from '../economy/overcharge';
import { createMission, tick } from '../mission';
import { runScenario } from '../testing/run-ticks';
import { OVERCHARGE } from './overcharge';

describe('the overcharge scenario', () => {
  it('has banks that are empty, half full and full, and fuel to spare', () => {
    const state = createMission({ scenario: OVERCHARGE, seed: 1 });
    const banks = state.buildings.filter(({ type }) => type === 'capacitorBank');
    expect(banks.map(chargeShare)).toEqual([0, 0.5, 1, 1]);
    const { production, need } = factionFuel(state, 'blue');
    expect(production).toBeGreaterThan(need);
  });

  it('turns an overcharge that is started when the flare is announced into a blackout', () => {
    const state = createMission({ scenario: OVERCHARGE, seed: 1 });
    while (flareStatus(state).phase === 'none') runScenario(state, OVERCHARGE, 1);
    const full = state.buildings.find((building) => chargeShare(building) === 1);
    if (!full) throw new Error('no full bank');
    expect(overchargeRefusal(state, full)).toBeNull();
    tick(state, [{ type: 'overcharge', faction: 'blue', buildingId: full.id }]);
    while (flareStatus(state).phase !== 'under way') tick(state);
    expect(surgeStatus(state, 'blue').phase).toBe('blackout');
  });
});
