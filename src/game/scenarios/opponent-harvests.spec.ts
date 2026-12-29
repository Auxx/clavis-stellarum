import { describe, expect, it } from 'vitest';
import { buildingsOf } from '../buildings/queries';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState } from '../mission';
import { runTicks } from '../testing/run-ticks';
import type { Unit } from '../units/unit';
import { VALUES } from '../values';
import { DEV_SCENARIOS } from './dev-scenarios';
import { OPPONENT_HARVESTS } from './opponent-harvests';

const create = () => createMission({ scenario: OPPONENT_HARVESTS, seed: 1 });
const harvestersOf = ({ units }: MissionState) =>
  units.filter(({ type, faction }) => type === 'harvester' && faction === 'green');

describe('the scenario of an opponent that harvests', () => {
  it('is a development scenario, found by its name', () => {
    expect(DEV_SCENARIOS[OPPONENT_HARVESTS.name]).toBe(OPPONENT_HARVESTS);
  });

  it('brings in substrate from both fields, with nobody of the player near', () => {
    const state = create();
    const { substrate } = state.resources.green;
    const from = new Set<number>();
    for (let i = 0; i < 60; i++) {
      runTicks(state, secondsToTicks(1));
      for (const { harvest } of harvestersOf(state)) {
        if (harvest?.phase === 'unloading' && harvest.refineryId) from.add(harvest.refineryId);
      }
    }
    expect(from.size).toBe(2);
    expect(state.resources.green.substrate - substrate).toBeGreaterThan(300);
    expect(state.result).toBeUndefined();
  });

  it('replaces a harvester, and has all flee to the camp without a refinery', () => {
    const state = create();
    (harvestersOf(state)[0] as Unit).health = 0;
    runTicks(state, secondsToTicks(VALUES.shortSupply.newHarvester) + 1);
    expect(harvestersOf(state)).toHaveLength(4);
    for (const refinery of buildingsOf(state, 'green', 'substrateRefinery')) refinery.health = 0;
    runTicks(state, secondsToTicks(60));
    const [camp] = buildingsOf(state, 'green', 'campCentre');
    if (!camp) throw new Error('no camp');
    for (const { x, y } of harvestersOf(state)) {
      expect(Math.hypot(x - camp.x, y - camp.y)).toBeLessThan(8);
    }
  });
});
