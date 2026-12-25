import { DIALOGUE } from '../../game/story/dialogue';
import { nextMissionsOf, withDialogue } from './next-mission';

describe('nextMissionsOf', () => {
  it('has the briefing of the version on offer, and whether it was heard (AC-HUB-009.2, 003.2)', () => {
    const { name, briefing, harderBriefing } = DIALOGUE.hotEdge;
    const hotEdge = { mission: 'hotEdge', harder: false } as const;
    expect(nextMissionsOf([hotEdge], ['foundation'])).toEqual([
      { mission: 'hotEdge', harder: false, name, briefing, seen: false },
    ]);
    expect(nextMissionsOf([{ ...hotEdge, harder: true }], ['hotEdge'])).toEqual([
      { mission: 'hotEdge', harder: true, name, briefing: harderBriefing, seen: true },
    ]);
  });
});

describe('withDialogue', () => {
  it('gives only a mission that somebody speaks in', () => {
    expect(withDialogue('foundation')).toBe('foundation');
    expect(withDialogue(undefined)).toBeUndefined();
    // Not the methods that every object has.
    expect(withDialogue('toString' as 'foundation')).toBeUndefined();
  });
});
