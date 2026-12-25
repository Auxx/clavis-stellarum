import { describe, expect, it } from 'vitest';
import { type CampaignMission, missionsAfter, turnedDownBy } from './missions';

const first = (mission: CampaignMission) => ({ mission, harder: false });
const harder = (mission: CampaignMission) => ({ mission, harder: true });

describe('the missions on offer (AC-HUB-003.3, REQ-HUB-009)', () => {
  it('are one at a time in the tutorial', () => {
    expect(missionsAfter(0, null)).toEqual([first('arrivalFee')]);
    expect(missionsAfter(1, null)).toEqual([first('firstInstalment')]);
    expect(missionsAfter(2, null)).toEqual([first('foundation')]);
  });

  it('are the two edges for mission 4 (AC-HUB-009.2)', () => {
    expect(missionsAfter(3, null)).toEqual([first('hotEdge'), first('darkEdge')]);
  });

  it.each(['hotEdge', 'darkEdge'] as const)(
    'are Collateral and the harder %s for mission 5, if that was turned down (AC-HUB-009.2)',
    (turnedDown) => {
      expect(missionsAfter(4, turnedDown)).toEqual([first('collateral'), harder(turnedDown)]);
    },
  );

  it('are none after mission 5, for now', () => {
    expect(missionsAfter(5, null)).toEqual([]);
    expect(missionsAfter(5, 'collateral')).toEqual([]);
  });
});

describe('the mission that is turned down (D-4.2)', () => {
  it('is none in the tutorial', () => {
    expect(turnedDownBy('arrivalFee', 0)).toBeNull();
    expect(turnedDownBy('foundation', 2)).toBeNull();
  });

  it('is the other one of mission 4', () => {
    expect(turnedDownBy('hotEdge', 3)).toBe('darkEdge');
    expect(turnedDownBy('darkEdge', 3)).toBe('hotEdge');
  });

  it('is Collateral when the harder one is played, and else nothing, as one comes back once', () => {
    expect(turnedDownBy('hotEdge', 4)).toBe('collateral');
    expect(turnedDownBy('darkEdge', 4)).toBe('collateral');
    expect(turnedDownBy('collateral', 4)).toBeNull();
  });
});
