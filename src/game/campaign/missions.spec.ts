import { describe, expect, it } from 'vitest';
import { type CampaignMission, isAtWar, missionsAfter, turnedDownAfter } from './missions';

const first = (mission: CampaignMission) => ({ mission, harder: false });
const harder = (mission: CampaignMission) => ({ mission, harder: true });

const TUTORIAL = ['arrivalFee', 'firstInstalment', 'foundation'] as const;
const EDGES = ['hotEdge', 'darkEdge'] as const;
const otherEdge = (edge: (typeof EDGES)[number]) => (edge === 'hotEdge' ? 'darkEdge' : 'hotEdge');

/** The missions offered after winning these ones of the choices, and the whole tutorial. */
const offeredAfter = (...won: CampaignMission[]) => missionsAfter([...TUTORIAL, ...won]);
const comesBackAfter = (...won: CampaignMission[]) => turnedDownAfter([...TUTORIAL, ...won]);

/** Every way through the whole campaign, as the missions in the order in which they are won. */
function everyWay(won: readonly CampaignMission[] = []): (readonly CampaignMission[])[] {
  const offered = missionsAfter(won);
  if (offered.length === 0) return [won];
  return offered.flatMap(({ mission }) => everyWay([...won, mission]));
}

describe('the missions on offer (AC-HUB-003.3, REQ-HUB-009)', () => {
  it('are one at a time in the tutorial', () => {
    expect(missionsAfter([])).toEqual([first('arrivalFee')]);
    expect(missionsAfter(TUTORIAL.slice(0, 1))).toEqual([first('firstInstalment')]);
    expect(missionsAfter(TUTORIAL.slice(0, 2))).toEqual([first('foundation')]);
  });

  it('are the two edges for mission 4 (AC-HUB-009.2)', () => {
    expect(offeredAfter()).toEqual([first('hotEdge'), first('darkEdge')]);
  });

  it.each(EDGES)('are Collateral and the harder other edge after %s (AC-HUB-009.2)', (edge) => {
    expect(offeredAfter(edge)).toEqual([first('collateral'), harder(otherEdge(edge))]);
  });

  it.each(EDGES)(
    'are both missions against Shinsei for mission 6 after %s and Collateral (AC-HUB-009.4, D-56.1)',
    (edge) => {
      expect(offeredAfter(edge, 'collateral')).toEqual([
        first('hostileTakeover'),
        first('runOnTheBank'),
      ]);
    },
  );

  it.each(EDGES)(
    'are Hostile takeover and the harder Collateral after both edges, %s first (AC-HUB-009.4, D-56.1)',
    (edge) => {
      expect(offeredAfter(edge, otherEdge(edge))).toEqual([
        first('hostileTakeover'),
        harder('collateral'),
      ]);
    },
  );

  it('are none after mission 6, whichever it was (AC-HUB-005.6)', () => {
    const ways = everyWay();
    // Two edges, then two missions, then two.
    expect(ways).toHaveLength(8);
    for (const way of ways) expect(way).toHaveLength(6);
  });

  it('are none after missions that were never offered', () => {
    expect(missionsAfter(['foundation'])).toEqual([]);
    expect(offeredAfter('collateral')).toEqual([]);
    expect(offeredAfter('hotEdge', 'hotEdge')).toEqual([]);
    expect(offeredAfter('hotEdge', 'darkEdge', 'runOnTheBank')).toEqual([]);
  });

  it('are each new once and harder at most once, which is right after they were turned down', () => {
    for (const way of everyWay()) {
      const offers = way.map((_, index) => missionsAfter(way.slice(0, index)));
      const names = offers.flat().map(({ mission, harder }) => `${mission} ${harder}`);
      expect(new Set(names).size, way.join()).toBe(names.length);
      for (const [index, offered] of offers.entries()) {
        for (const { mission } of offered.filter((other) => other.harder)) {
          const before = offers[index - 1] ?? [];
          expect(before).toContainEqual(first(mission));
          expect(way[index - 1]).not.toBe(mission);
        }
      }
    }
  });
});

describe('the mission that is turned down (D-4.2)', () => {
  it('is none in the tutorial', () => {
    for (let won = 0; won <= 3; won++) expect(turnedDownAfter(TUTORIAL.slice(0, won))).toBeNull();
  });

  it.each(EDGES)('is the other one of mission 4 after %s', (edge) => {
    expect(comesBackAfter(edge)).toBe(otherEdge(edge));
  });

  it.each(EDGES)(
    'is Collateral when the harder edge is played after %s, and else nothing, as one comes back once',
    (edge) => {
      expect(comesBackAfter(edge, otherEdge(edge))).toBe('collateral');
      expect(comesBackAfter(edge, 'collateral')).toBeNull();
    },
  );

  // What 0.7.0 goes on with.
  it.each<[readonly CampaignMission[], CampaignMission | null]>([
    [['collateral', 'hostileTakeover'], 'runOnTheBank'],
    [['collateral', 'runOnTheBank'], 'hostileTakeover'],
    [['darkEdge', 'collateral'], 'hostileTakeover'],
    // The harder Collateral never comes back.
    [['darkEdge', 'hostileTakeover'], null],
  ])('is right after missions 5 and 6, %j', (won, turnedDown) => {
    expect(comesBackAfter('hotEdge', ...won)).toBe(turnedDown);
  });
});

describe('the war with Shinsei', () => {
  it('begins with mission 6, whichever that is', () => {
    const fifth = [...TUTORIAL, 'hotEdge', 'collateral'] as const;
    expect(isAtWar(fifth.slice(0, 4))).toBe(false);
    expect(isAtWar(fifth)).toBe(true);
    expect(isAtWar([...fifth, 'runOnTheBank'])).toBe(true);
  });
});
