import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { createMission, tick } from '../mission';
import { deepestOverlap, isOnFreeTile } from '../testing/units';
import { DEV_SCENARIOS } from './dev-scenarios';
import { HEAD_OFFICE } from './head-office';

describe('the head office scenario', () => {
  const create = () => createMission({ scenario: HEAD_OFFICE, seed: 1 });

  it('is a development scenario, found by its name, with a text for each goal', () => {
    expect(DEV_SCENARIOS['headOffice']).toBe(HEAD_OFFICE);
    expect(Object.keys(HEAD_OFFICE.goalTexts ?? {})).toEqual([
      'headOfficeDestroyed',
      'ruinsSearched',
    ]);
  });

  it('starts with every unit on free ground', () => {
    const state = create();
    for (const unit of state.units) {
      // A deployed mech blocks its own tile.
      if (!unit.deployed) expect(isOnFreeTile(state, unit), unit.type).toBe(true);
    }
    expect(deepestOverlap(state.units)).toBe(0);
  });

  it('is won by an attack on the head office and a walk into its ruins', () => {
    const state = create();
    const office = state.buildings.find(({ type }) => type === 'headOffice');
    if (!office) throw new Error('no head office');
    const units = () => state.units.filter(({ faction }) => faction === 'blue').map(({ id }) => id);
    tick(state, [{ type: 'attack', faction: 'blue', unitIds: units(), targetId: office.id }]);
    for (let i = 0; i < secondsToTicks(180) && state.gaveUp.length === 0; i++) tick(state);
    expect(state.gaveUp).toEqual(['green']);
    // Somebody is left to give up, a raid on its way among them.
    expect(state.units.filter(({ faction }) => faction === 'green').length).toBeGreaterThan(2);
    tick(state, [
      { type: 'move', faction: 'blue', unitIds: units(), x: office.x + 2, y: office.y + 2 },
    ]);
    for (let i = 0; i < secondsToTicks(60) && !state.story?.endsAt; i++) tick(state);
    tick(state, [{ type: 'storyHeard' }]);
    expect(state.result?.outcome).toBe('won');
  });
});
