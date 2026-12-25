import { describe, expect, it } from 'vitest';
import { BONUSES } from '../bonuses';
import type { CampaignMission } from './missions';
import {
  type CampaignProgress,
  bonusesOf,
  HUB_BUILDINGS,
  isPossible,
  MINI_GAMES,
  NEW_CAMPAIGN,
  NEW_VISIT,
  offersOf,
  RESEARCH,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withResearch,
} from './visit';

/** One way through the campaign, with mission 5 as its last. */
const WAY: readonly CampaignMission[] = [
  'arrivalFee',
  'firstInstalment',
  'foundation',
  'hotEdge',
  'collateral',
];

/** Wins a mission, with its statement, which the app adds. */
const win = (progress: CampaignProgress, mission: CampaignMission): CampaignProgress => ({
  ...withMissionWon(progress, mission),
  statements: [...progress.statements, { mission }],
});

/** The visit after a mission, 1 to 5, with nothing chosen in those before. */
const visitAfter = (mission: number) => WAY.slice(0, mission).reduce(win, NEW_CAMPAIGN);

const FIRST_RESEARCH = ['flareProtection', 'strongerWalls'];

describe('what is open in a visit (AC-HUB-005.1)', () => {
  it.each([
    [1, { research: [], buildings: [], miniGames: [] }],
    [2, { research: FIRST_RESEARCH, buildings: [], miniGames: [] }],
    [3, { research: FIRST_RESEARCH, buildings: HUB_BUILDINGS, miniGames: ['supplyHack'] }],
    [4, { research: FIRST_RESEARCH, buildings: HUB_BUILDINGS, miniGames: ['supplyHack'] }],
  ])('is what the table says after mission %i', (mission, offers) => {
    expect(offersOf(visitAfter(mission))).toEqual(offers);
  });

  it('is nothing before mission 1', () => {
    expect(offersOf(NEW_CAMPAIGN)).toEqual({ research: [], buildings: [], miniGames: [] });
  });

  it.each([
    ['clinic', ['tougherInfantry', 'sharperInfantry'], ['supplyHack', 'implantTuning']],
    ['workshop', ['strongerTurrets', 'productivePlants'], ['supplyHack', 'gridRerouting']],
    ['market', ['largerLoads', 'fasterPumps'], ['supplyHack']],
  ] as const)(
    'has what the %s adds once it is finished, and not before (AC-HUB-007.3)',
    (building, research, miniGames) => {
      const chosen = withBuilding(visitAfter(3), building);
      expect(offersOf(chosen).research).toEqual(FIRST_RESEARCH);
      expect(offersOf(chosen).miniGames).toEqual(['supplyHack']);
      const offers = offersOf(win(chosen, 'hotEdge'));
      expect(offers.research).toEqual([...FIRST_RESEARCH, ...research]);
      expect(offers.miniGames).toEqual(miniGames);
    },
  );

  it('has nothing that was researched or constructed before (AC-HUB-006.4)', () => {
    let progress = win(withResearch(visitAfter(2), 'strongerWalls'), 'foundation');
    expect(offersOf(progress).research).toEqual(['flareProtection']);
    progress = withBuilding(withResearch(progress, 'flareProtection'), 'market');
    progress = win(progress, 'darkEdge');
    expect(offersOf(progress).research).toEqual(['largerLoads', 'fasterPumps']);
    expect(offersOf(progress).buildings).toEqual(['clinic', 'workshop']);
  });

  it('is nothing after mission 5, though the visit is there (AC-HUB-005.6)', () => {
    const progress = win(withBuilding(visitAfter(4), 'clinic'), 'collateral');
    expect(offersOf(progress)).toEqual({ research: [], buildings: [], miniGames: [] });
    expect(progress.visit).toEqual(NEW_VISIT);
    expect(progress.buildings).toEqual(['clinic']);
    expect(withResearch(progress, 'strongerWalls')).toBe(progress);
  });

  it('knows every bonus there is, as research or from a mini game', () => {
    expect([...Object.keys(RESEARCH), ...Object.keys(MINI_GAMES)]).toEqual(BONUSES);
  });
});

describe('choosing (AC-HUB-005.4)', () => {
  it('can be changed until the mission is won', () => {
    let progress = withResearch(visitAfter(3), 'strongerWalls');
    progress = withBuilding(progress, 'clinic');
    // What was chosen is still offered, beside the others.
    expect(offersOf(progress).research).toEqual(FIRST_RESEARCH);
    expect(offersOf(progress).buildings).toEqual(HUB_BUILDINGS);
    progress = withBuilding(withResearch(progress, 'flareProtection'), 'market');
    expect(progress.visit).toMatchObject({ research: 'flareProtection', building: 'market' });
    expect(progress.research).toEqual([]);
    expect(progress.buildings).toEqual([]);
  });

  it('is for good once the mission is won, and the next visit is a new one', () => {
    let progress = withBuilding(withResearch(visitAfter(3), 'strongerWalls'), 'clinic');
    progress = win(progress, 'hotEdge');
    expect(progress.research).toEqual(['strongerWalls']);
    expect(progress.buildings).toEqual(['clinic']);
    expect(progress.visit).toEqual(NEW_VISIT);
  });

  it('refuses what is not offered', () => {
    const second = visitAfter(2);
    expect(withResearch(second, 'tougherInfantry')).toBe(second);
    expect(withBuilding(second, 'clinic')).toBe(second);
    expect(withMiniGameStarted(second, 'supplyHack')).toBe(second);
    const third = visitAfter(3);
    expect(withMiniGameStarted(third, 'implantTuning')).toBe(third);
  });
});

describe('the mini game of a visit (AC-HUB-008.3, 008.4)', () => {
  const started = withMiniGameStarted(visitAfter(3), 'supplyHack');

  it('counts from its start, and gives no boost until it is won', () => {
    expect(started.visit.miniGame).toEqual({ game: 'supplyHack', won: false });
    expect(offersOf(started).miniGames).toEqual([]);
    expect(withMiniGameStarted(started, 'supplyHack')).toBe(started);
    expect(bonusesOf(started)).toEqual([]);
  });

  it('gives its boost for the next mission only', () => {
    const won = withMiniGameWon(started);
    expect(bonusesOf(won)).toEqual(['supplyHack']);
    expect(withMiniGameStarted(won, 'supplyHack')).toBe(won);
    const next = win(won, 'hotEdge');
    expect(bonusesOf(next)).toEqual([]);
    expect(offersOf(next).miniGames).toEqual(['supplyHack']);
  });

  it("can't be won without having started", () => {
    const third = visitAfter(3);
    expect(withMiniGameWon(third)).toBe(third);
  });
});

describe('what a mission starts with (AC-HUB-006.3, 006.6)', () => {
  it("is all research, this visit's too, and the boost", () => {
    let progress = win(withResearch(visitAfter(2), 'strongerWalls'), 'foundation');
    progress = withResearch(progress, 'flareProtection');
    progress = withMiniGameWon(withMiniGameStarted(progress, 'supplyHack'));
    expect(bonusesOf(progress)).toEqual(['strongerWalls', 'flareProtection', 'supplyHack']);
  });

  it('is nothing at first', () => {
    expect(bonusesOf(NEW_CAMPAIGN)).toEqual([]);
  });
});

describe('the mission that comes back (AC-HUB-009.2)', () => {
  it('is remembered for one visit', () => {
    const fourth = visitAfter(4);
    expect(fourth.turnedDown).toBe('darkEdge');
    expect(win(fourth, 'collateral').turnedDown).toBeNull();
    expect(win(fourth, 'darkEdge').turnedDown).toBe('collateral');
  });
});

describe('a campaign that is possible', () => {
  it('is every one that can be played', () => {
    /** Goes every way through the campaign, with every choice that can be made. */
    const seen = { count: 0 };
    const play = (progress: CampaignProgress) => {
      seen.count++;
      if (!isPossible(progress)) expect(progress).toBe('possible');
      const { research, buildings, miniGames } = offersOf(progress);
      const visits = [undefined, ...research].flatMap((option) => {
        const known = option ? withResearch(progress, option) : progress;
        return [undefined, ...buildings].map((type) => (type ? withBuilding(known, type) : known));
      });
      for (const visit of visits) if (!isPossible(visit)) expect(visit).toBe('possible');
      for (const game of miniGames) {
        const started = withMiniGameStarted(progress, game);
        expect(isPossible(started) && isPossible(withMiniGameWon(started))).toBe(true);
      }
      const won = progress.statements.length;
      const missions: CampaignMission[] =
        won === 3
          ? ['hotEdge', 'darkEdge']
          : won === 4
            ? ['collateral', progress.turnedDown ?? 'collateral']
            : WAY.slice(won, won + 1);
      for (const visit of visits) for (const mission of missions) play(win(visit, mission));
    };
    play(NEW_CAMPAIGN);
    expect(seen.count).toBeGreaterThan(500);
  });

  const third = visitAfter(3);
  const fourth = visitAfter(4);
  const fifth = visitAfter(5);
  const visit = (changes: Partial<CampaignProgress['visit']>) => ({ ...NEW_VISIT, ...changes });
  it.each<[string, CampaignProgress]>([
    ['a mission out of turn', { ...third, statements: third.statements.slice(1) }],
    [
      'a mission after the last',
      { ...fifth, statements: [...fifth.statements, { mission: 'hotEdge' }] },
    ],
    ['no mission turned down', { ...fourth, turnedDown: null }],
    ['a mission turned down that was won', { ...fourth, turnedDown: 'hotEdge' }],
    [
      'research before it is open',
      { ...visitAfter(1), visit: visit({ research: 'strongerWalls' }) },
    ],
    ['research from before it was open', { ...visitAfter(2), research: ['strongerWalls'] }],
    ['two researches of one visit', { ...third, research: ['strongerWalls', 'flareProtection'] }],
    [
      'the same research twice',
      { ...third, research: ['strongerWalls'], visit: visit({ research: 'strongerWalls' }) },
    ],
    ['research without its building', { ...fourth, visit: visit({ research: 'tougherInfantry' }) }],
    [
      'research of the building that is under construction',
      { ...third, visit: visit({ building: 'clinic', research: 'tougherInfantry' }) },
    ],
    [
      'research from before its building was finished',
      { ...fourth, buildings: ['clinic'], research: ['tougherInfantry'] },
    ],
    [
      'research from before the second building was finished',
      { ...fifth, buildings: ['clinic', 'market'], research: ['fasterPumps'] },
    ],
    ['a building before it is open', { ...visitAfter(2), visit: visit({ building: 'clinic' }) }],
    ['two buildings of one visit', { ...fourth, buildings: ['clinic', 'market'] }],
    [
      'the same building twice',
      { ...fourth, buildings: ['clinic'], visit: visit({ building: 'clinic' }) },
    ],
    [
      'a mini game before it is open',
      { ...visitAfter(2), visit: visit({ miniGame: { game: 'supplyHack', won: false } }) },
    ],
    [
      'a mini game without its building',
      { ...fourth, visit: visit({ miniGame: { game: 'gridRerouting', won: true } }) },
    ],
  ])('is not one with %s', (_, progress) => {
    expect(isPossible(progress)).toBe(false);
  });
});
