import { describe, expect, it, vi } from 'vitest';
import { type CampaignMission, missionsAfter, turnedDownAfter } from './missions';
import { isPossible, NEW_CAMPAIGN, NO_OFFERS, offersOf } from './visit';

// As `angular.json` does it for the real site.
vi.mock('./last-mission', () => import('./last-mission.production'));

const EIGHTH: readonly CampaignMission[] = [
  'arrivalFee',
  'firstInstalment',
  'foundation',
  'hotEdge',
  'collateral',
  'hostileTakeover',
  'assetRecovery',
  'bigStrike',
];

describe('the campaign on the real site, until both attacks are in the game (D-60.9)', () => {
  it('ends after mission 8', () => {
    expect(missionsAfter(EIGHTH.slice(0, 7))).toHaveLength(2);
    expect(missionsAfter(EIGHTH)).toEqual([]);
    const statements = EIGHTH.map((mission) => ({ mission }));
    expect(offersOf({ ...NEW_CAMPAIGN, statements })).toEqual(NO_OFFERS);
  });

  it('has the same save after mission 8 as the version that goes on from it', () => {
    expect(turnedDownAfter(EIGHTH)).toBeNull();
    const statements = EIGHTH.map((mission) => ({ mission }));
    expect(isPossible({ ...NEW_CAMPAIGN, statements })).toBe(true);
  });
});
