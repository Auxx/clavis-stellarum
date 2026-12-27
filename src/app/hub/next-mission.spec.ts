import { forcesOf } from '../../game/campaign/forces';
import { missionsAfter } from '../../game/campaign/missions';
import { COLLATERAL, COLLATERAL_HARDER } from '../../game/scenarios/collateral';
import { SCENARIOS } from '../../game/scenarios/scenario';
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

describe('mission 6 (D-56.1)', () => {
  it('is Hostile takeover or Run on the bank after Collateral', () => {
    const won = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'collateral'] as const;
    const next = nextMissionsOf(missionsAfter(won));
    expect(next.map(({ mission }) => mission)).toEqual(['hostileTakeover', 'runOnTheBank']);
    const inGame = Object.values(SCENARIOS).map(({ story }) => story);
    expect(inGame).toEqual(expect.arrayContaining(['hostileTakeover', 'runOnTheBank']));
  });
});

describe('Collateral as mission 6 (AC-HUB-009.4)', () => {
  it('is offered with its own briefing to whoever turned it down, beside Hostile takeover', () => {
    const won = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'darkEdge'] as const;
    const next = nextMissionsOf(missionsAfter(won));
    const { harderBriefing } = DIALOGUE.collateral;
    expect(next).toMatchObject([
      { mission: 'hostileTakeover', harder: false, seen: false },
      { mission: 'collateral', harder: true, briefing: harderBriefing, seen: false },
    ]);
    const { name, harder } = COLLATERAL_HARDER;
    expect(harder).toBe(true);
    expect(SCENARIOS[name]).toBe(COLLATERAL_HARDER);
  });
});

describe('what the informant knows', () => {
  it('is asked for the version on offer (AC-HUB-011.4)', () => {
    const forces = forcesOf({ ...COLLATERAL, sends: {} });
    const offered = [
      { mission: 'hotEdge', harder: true },
      { mission: 'collateral', harder: false },
    ] as const;
    const missions = nextMissionsOf(offered, [], ({ harder }) => (harder ? undefined : forces));
    expect(missions.map((mission) => mission.forces)).toEqual([undefined, forces]);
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
