import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_MISSIONS,
  type CampaignMission,
  earliestNumberOf,
  isAtWar,
  isChoiceMission,
  isFieldManager,
  isTheirCityNext,
  isTurnedDownForGood,
  missionsAfter,
  type OfferedMission,
  turnedDownAfter,
  wayTo,
} from './missions';

const first = (mission: CampaignMission) => ({ mission, harder: false });
const harder = (mission: CampaignMission) => ({ mission, harder: true });

const TUTORIAL = ['arrivalFee', 'firstInstalment', 'foundation'] as const;
const EDGES = ['hotEdge', 'darkEdge'] as const;
/** Both ways to attack the city of Shinsei Biotech, neither of which has a card yet: 0.8.0-09. */
const THEIR_CITY = ['shockTreatment', 'throughTheGardens'] as const;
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

  /** The mission of this number on a way, and the one that was turned down for it. */
  const choiceOf = (way: readonly CampaignMission[], number: number) => {
    const offered = missionsAfter(way.slice(0, number - 1));
    const nameOf = ({ mission, harder }: OfferedMission) =>
      harder ? `${mission}, harder` : mission;
    const [won, turnedDown] = [true, false].map((isWon) =>
      offered.filter(({ mission }) => (mission === way[number - 1]) === isWon).map(nameOf),
    );
    return `${turnedDown?.join() ?? ''} by ${won?.join() ?? ''}`;
  };

  // The tables of the requirements. What is new comes first.
  it.each<[string, number, Record<string, readonly OfferedMission[]>]>([
    [
      'AC-HUB-009.5',
      7,
      {
        'hostileTakeover by runOnTheBank': [first('assetRecovery'), harder('hostileTakeover')],
        'hostileTakeover by collateral, harder': [first('runOnTheBank'), harder('hostileTakeover')],
        'runOnTheBank by hostileTakeover': [first('assetRecovery'), harder('runOnTheBank')],
        'collateral, harder by hostileTakeover': [first('runOnTheBank'), first('assetRecovery')],
      },
    ],
    [
      'AC-HUB-009.6',
      8,
      {
        'assetRecovery by hostileTakeover, harder': [first('bigStrike'), harder('assetRecovery')],
        'assetRecovery by runOnTheBank, harder': [first('bigStrike'), harder('assetRecovery')],
        'assetRecovery by runOnTheBank': [first('bigStrike'), harder('assetRecovery')],
        'runOnTheBank by hostileTakeover, harder': [first('assetRecovery'), harder('runOnTheBank')],
        'runOnTheBank by assetRecovery': [first('bigStrike'), harder('runOnTheBank')],
        'hostileTakeover, harder by assetRecovery': [first('bigStrike'), first('shortSupply')],
        'runOnTheBank, harder by assetRecovery': [first('bigStrike'), first('shortSupply')],
        'hostileTakeover, harder by runOnTheBank': [first('assetRecovery'), first('bigStrike')],
      },
    ],
  ])('are those of the table on every way (%s)', (_, number, table) => {
    const seen = new Set<string>();
    for (const way of everyWay()) {
      const choice = choiceOf(way, number - 1);
      seen.add(choice);
      expect(missionsAfter(way.slice(0, number - 1)), way.join()).toEqual(table[choice]);
    }
    // Each row can be played.
    expect([...seen].sort()).toEqual(Object.keys(table).sort());
  });

  it('are two from mission 4 on, and none after mission 9, on every way (AC-HUB-005.6)', () => {
    const ways = everyWay();
    // Six choices between two.
    expect(ways).toHaveLength(2 ** 6);
    for (const way of ways) {
      expect(way).toHaveLength(9);
      expect(new Set(way).size, way.join()).toBe(9);
      for (let won = 3; won < 9; won++) expect(missionsAfter(way.slice(0, won))).toHaveLength(2);
      expect(missionsAfter(way)).toEqual([]);
    }
  });

  it('are both attacks on the city of Shinsei for mission 9 on every way, and never before (AC-HUB-009.8)', () => {
    for (const way of everyWay()) {
      expect(missionsAfter(way.slice(0, 8)), way.join()).toEqual(THEIR_CITY.map(first));
      const before = way.slice(0, 8).flatMap((_, index) => missionsAfter(way.slice(0, index)));
      const names = before.map(({ mission }) => mission);
      expect(THEIR_CITY.some((mission) => names.includes(mission))).toBe(false);
    }
  });

  it('have Short supply only after Collateral as mission 5 and Asset recovery as 7 (D-58.1)', () => {
    for (const way of everyWay()) {
      const isOffered = missionsAfter(way.slice(0, 7)).some(
        ({ mission }) => mission === 'shortSupply',
      );
      expect(isOffered, way.join()).toBe(way[4] === 'collateral' && way[6] === 'assetRecovery');
    }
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

describe('what is turned down for mission 8 or 9 (AC-HUB-009.6, 009.8)', () => {
  it('never comes back, on every way', () => {
    for (const way of everyWay()) {
      expect(turnedDownAfter(way.slice(0, 8)), way.join()).toBeNull();
      expect(turnedDownAfter(way), way.join()).toBeNull();
    }
  });
});

describe('the number of a mission outside the campaign (AC-WAR-005.6)', () => {
  it('is the earliest that it can be', () => {
    const earliest = new Map<string, number>();
    for (const way of everyWay()) {
      way.forEach((_, index) => {
        for (const { mission, harder } of missionsAfter(way.slice(0, index))) {
          const name = `${mission} ${harder}`;
          earliest.set(name, Math.min(earliest.get(name) ?? Infinity, index + 1));
          expect(earliestNumberOf(mission, harder)).toBeLessThanOrEqual(index + 1);
        }
      });
    }
    expect(Object.fromEntries(earliest)).toMatchObject({
      'arrivalFee false': 1,
      'hotEdge false': 4,
      'hotEdge true': 5,
      'collateral false': 5,
      'collateral true': 6,
      'hostileTakeover false': 6,
      'runOnTheBank false': 6,
      'assetRecovery false': 7,
      'hostileTakeover true': 7,
      'runOnTheBank true': 7,
      'assetRecovery true': 8,
      'bigStrike false': 8,
      'shortSupply false': 8,
      'shockTreatment false': 9,
      'throughTheGardens false': 9,
    });
    for (const [name, number] of earliest) {
      const [mission, isHarder] = name.split(' ');
      expect(earliestNumberOf(mission, isHarder === 'true'), name).toBe(number);
    }
  });

  it('goes by a way without an attack on the city that was turned down, where there is one (AC-APP-010.8)', () => {
    const wanted = new Set(
      everyWay().flatMap((way) =>
        way.flatMap((_, index) =>
          missionsAfter(way.slice(0, index)).map((one) => JSON.stringify(one)),
        ),
      ),
    );
    for (const text of wanted) {
      const one = JSON.parse(text) as OfferedMission;
      const way = wayTo(one) ?? [];
      const turnedDown = way.some(
        (mission, index) =>
          mission !== 'runOnTheBank' &&
          missionsAfter(way.slice(0, index)).some((other) => other.mission === 'runOnTheBank'),
      );
      expect(turnedDown, text).toBe(one.mission === 'runOnTheBank' && one.harder);
      expect(way.length + 1, text).toBe(earliestNumberOf(one.mission, one.harder));
    }
  });

  it('is none for what is not in the campaign', () => {
    expect(earliestNumberOf(undefined)).toBeNull();
    expect(earliestNumberOf('goals')).toBeNull();
    // Mission 1 never comes back, and neither does mission 9.
    expect(earliestNumberOf('arrivalFee', true)).toBeNull();
    expect(earliestNumberOf('shockTreatment', true)).toBeNull();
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

describe('isChoiceMission', () => {
  it('is every mission but those of the tutorial, and those that have no card yet', () => {
    expect(TUTORIAL.some(isChoiceMission)).toBe(false);
    expect(THEIR_CITY.some(isChoiceMission)).toBe(false);
    const without: readonly CampaignMission[] = [...TUTORIAL, ...THEIR_CITY];
    const others = CAMPAIGN_MISSIONS.filter((mission) => !without.includes(mission));
    expect(others.every(isChoiceMission)).toBe(true);
  });
});

describe('the attack on the city of Shinsei Biotech', () => {
  const eighth = [
    ...TUTORIAL,
    'hotEdge',
    'collateral',
    'hostileTakeover',
    'assetRecovery',
    'bigStrike',
  ] as const;
  const ninth = [...eighth, 'shockTreatment'] as const;

  it('comes after mission 8, and is over after mission 9', () => {
    expect(isTheirCityNext(eighth.slice(0, 7))).toBe(false);
    expect(isTheirCityNext(eighth)).toBe(true);
    expect(isTheirCityNext(ninth)).toBe(false);
  });

  it('leaves no time for what is turned down for mission 8, and is itself offered once', () => {
    expect(isTurnedDownForGood(eighth.slice(0, 6))).toBe(false);
    expect(isTurnedDownForGood(eighth.slice(0, 7))).toBe(true);
    expect(isTurnedDownForGood(eighth)).toBe(true);
  });

  it('leaves the player a field manager (D-60.11)', () => {
    expect(isFieldManager(ninth)).toBe(true);
  });
});
