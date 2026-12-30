import { describe, expect, it } from 'vitest';
import { BONUSES } from '../bonuses';
import { createMission, tick } from '../mission';
import { RUN_ON_THE_BANK_HARDER } from '../scenarios/run-on-the-bank';
import { type CampaignMission, missionsAfter } from './missions';
import {
  ADVANCED_RESEARCH,
  buildingAtRiskOf,
  type CampaignProgress,
  bonusesOf,
  hasInformant,
  HUB_BUILDINGS,
  type HubBuilding,
  isPossible,
  type MiniGame,
  MINI_GAMES,
  NEW_CAMPAIGN,
  NEW_VISIT,
  NO_OFFERS,
  offersOf,
  puzzleSizeOf,
  RESEARCH,
  RESEARCH_BUILDINGS,
  standingBuildingsOf,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withRebuild,
  withResearch,
  withUpgrade,
} from './visit';

/** One way through the campaign, with mission 9 as its last. */
const WAY: readonly CampaignMission[] = [
  'arrivalFee',
  'firstInstalment',
  'foundation',
  'hotEdge',
  'collateral',
  'hostileTakeover',
  'assetRecovery',
  'bigStrike',
  'shockTreatment',
];

/** Wins a mission, with its statement, which the app adds. */
const win = (
  progress: CampaignProgress,
  mission: CampaignMission,
  destroyed?: readonly HubBuilding[],
): CampaignProgress => ({
  ...withMissionWon(progress, mission, destroyed),
  statements: [...progress.statements, { mission }],
});

/** The visit after a mission, 1 to 9, with nothing chosen in those before. */
const visitAfter = (mission: number) =>
  WAY.slice(0, mission).reduce((progress, next) => win(progress, next), NEW_CAMPAIGN);

/** The visit after mission 5, with the clinic of visit 3 and what was built in visit 4. */
const afterFifth = (fourthVisit: (progress: CampaignProgress) => CampaignProgress) =>
  win(fourthVisit(win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge')), 'collateral');

const FIRST_RESEARCH = ['flareProtection', 'strongerWalls'];
/** What a visit offers in which nothing was finished before. */
const FROM_THIRD = {
  research: FIRST_RESEARCH,
  buildings: ['clinic', 'workshop', 'market', 'bar'],
  upgrades: [],
  rebuilds: [],
  miniGames: ['supplyHack'],
};

describe('what is open in a visit (AC-HUB-005.1)', () => {
  it.each([
    [1, NO_OFFERS],
    [2, { ...NO_OFFERS, research: FIRST_RESEARCH }],
    [3, FROM_THIRD],
    [4, FROM_THIRD],
    [5, FROM_THIRD],
    [6, FROM_THIRD],
    [7, FROM_THIRD],
    [8, FROM_THIRD],
  ])('is what the table says after mission %i', (mission, offers) => {
    expect(offersOf(visitAfter(mission))).toEqual(offers);
  });

  it('is nothing before mission 1', () => {
    expect(offersOf(NEW_CAMPAIGN)).toEqual(NO_OFFERS);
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
    expect(offersOf(progress).buildings).toEqual(['clinic', 'workshop', 'bar']);
  });

  it('is nothing after mission 9, though the visit is there (AC-HUB-005.6)', () => {
    const progress = win(withBuilding(visitAfter(8), 'clinic'), 'throughTheGardens');
    expect(offersOf(progress)).toEqual(NO_OFFERS);
    expect(progress.visit).toEqual(NEW_VISIT);
    expect(progress.buildings).toEqual(['clinic']);
    expect(withResearch(progress, 'strongerWalls')).toBe(progress);
  });

  it('knows every bonus there is, as research or from a mini game, plain or stronger', () => {
    const games = Object.keys(MINI_GAMES);
    expect([
      ...Object.keys(RESEARCH),
      ...Object.keys(ADVANCED_RESEARCH),
      ...games,
      ...games.map((game) => `stronger${game.charAt(0).toUpperCase()}${game.slice(1)}`),
    ]).toEqual(BONUSES);
  });
});

describe('an upgrade (AC-HUB-010.1, 010.2)', () => {
  const withClinic = win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge');

  it('is offered for a finished building, and not for one under construction', () => {
    expect(offersOf(withBuilding(visitAfter(3), 'clinic')).upgrades).toEqual([]);
    expect(offersOf(withClinic).upgrades).toEqual(['clinic']);
    expect(offersOf(withClinic).buildings).toEqual(['workshop', 'market', 'bar']);
    const third = visitAfter(3);
    expect(withUpgrade(third, 'clinic')).toBe(third);
    expect(withUpgrade(withClinic, 'market')).toBe(withClinic);
  });

  it('takes the place of a new building, and the other way round', () => {
    const upgraded = withUpgrade(withBuilding(withClinic, 'market'), 'clinic');
    expect(upgraded.visit).toMatchObject({ building: null, upgrade: 'clinic' });
    // It can still be changed.
    expect(offersOf(upgraded)).toEqual(offersOf(withClinic));
    const built = withBuilding(upgraded, 'market');
    expect(built.visit).toMatchObject({ building: 'market', upgrade: null });
  });

  it('is finished once the next mission is won, and then not offered again', () => {
    const next = win(withUpgrade(withClinic, 'clinic'), 'collateral');
    expect(next).toMatchObject({ buildings: ['clinic'], upgrades: ['clinic'], visit: NEW_VISIT });
    expect(offersOf(next).upgrades).toEqual([]);
    expect(withUpgrade(next, 'clinic')).toBe(next);
  });

  it('leaves everything that the building gives open meanwhile', () => {
    const { research, miniGames } = offersOf(withUpgrade(withClinic, 'clinic'));
    expect(research).toEqual([...FIRST_RESEARCH, 'tougherInfantry', 'sharperInfantry']);
    expect(miniGames).toEqual(['supplyHack', 'implantTuning']);
  });

  it.each([
    ['clinic', ['tougherVehicles', 'fasterTraining']],
    ['workshop', ['tougherBuildings', 'longerOvercharge']],
    ['market', ['betterRefining', 'fasterHarvesters']],
  ] as const)('of the %s adds its advanced research (AC-HUB-010.3)', (building, advanced) => {
    const built = win(withBuilding(visitAfter(3), building), 'hotEdge');
    const before = offersOf(built).research;
    const next = win(withUpgrade(built, building), 'collateral');
    expect(offersOf(next).research).toEqual([...before, ...advanced]);
    const known = withResearch(next, advanced[0]);
    expect(bonusesOf(known)).toEqual([advanced[0]]);
    // Not without the upgrade.
    const without = win(built, 'collateral');
    expect(withResearch(without, advanced[0])).toBe(without);
  });
});

describe('the bar (AC-HUB-011.1, 011.3)', () => {
  it('gives no research and no mini game, also upgraded', () => {
    const plain = visitAfter(4);
    const bar = win(withBuilding(visitAfter(3), 'bar'), 'hotEdge');
    expect(offersOf(bar)).toEqual({
      ...offersOf(plain),
      buildings: RESEARCH_BUILDINGS,
      upgrades: ['bar'],
    });
    const upgraded = win(withUpgrade(bar, 'bar'), 'collateral');
    expect(upgraded.upgrades).toEqual(['bar']);
    expect(offersOf(upgraded)).toEqual({ ...offersOf(bar), upgrades: [] });
  });
});

describe('damage to the city (AC-HUB-012.1 to 012.3)', () => {
  const twoBuildings = afterFifth((progress) => withBuilding(progress, 'market'));

  it('is what was destroyed in Run on the bank, although it was won', () => {
    expect(win(twoBuildings, 'runOnTheBank').damaged).toEqual([]);
    expect(win(twoBuildings, 'runOnTheBank', ['market']).damaged).toEqual(['market']);
    expect(win(twoBuildings, 'runOnTheBank', ['market', 'clinic']).damaged).toEqual([
      'clinic',
      'market',
    ]);
  });

  it('is the building that was finished first if Run on the bank was turned down', () => {
    expect(win(twoBuildings, 'hostileTakeover').damaged).toEqual(['clinic']);
    expect(win(visitAfter(5), 'hostileTakeover').damaged).toEqual([]);
  });

  it('is none when Run on the bank was not on offer', () => {
    const { statements, ...rest } = win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge');
    expect(rest.damaged).toEqual([]);
    const fifth = win({ statements, ...rest }, 'darkEdge');
    expect(fifth.damaged).toEqual([]);
    for (const mission of ['hostileTakeover', 'collateral'] as const) {
      expect(win(fifth, mission).damaged).toEqual([]);
    }
  });

  it("can't be on a building that is under construction", () => {
    const chosen = withBuilding(visitAfter(5), 'clinic');
    expect(win(chosen, 'hostileTakeover')).toMatchObject({ buildings: ['clinic'], damaged: [] });
    expect(win(chosen, 'runOnTheBank', ['clinic']).damaged).toEqual([]);
  });

  it('can be on one that is being upgraded, which keeps the upgrade', () => {
    const upgrading = withUpgrade(twoBuildings, 'clinic');
    expect(win(upgrading, 'hostileTakeover')).toMatchObject({
      upgrades: ['clinic'],
      damaged: ['clinic'],
    });
  });

  it('takes away what the building gives, and leaves the research that was done', () => {
    const upgraded = withResearch(
      afterFifth((progress) => withUpgrade(withResearch(progress, 'tougherInfantry'), 'clinic')),
      'tougherVehicles',
    );
    const damaged = { ...upgraded, damaged: ['clinic'] as const };
    expect(offersOf(upgraded).research).toContain('fasterTraining');
    expect(offersOf(damaged)).toEqual({
      research: FIRST_RESEARCH,
      buildings: ['workshop', 'market', 'bar'],
      upgrades: [],
      rebuilds: ['clinic'],
      miniGames: ['supplyHack'],
    });
    expect(bonusesOf(damaged)).toEqual(['tougherInfantry', 'tougherVehicles']);
    const notUpgraded = { ...twoBuildings, damaged: ['clinic'] as const };
    expect(offersOf(notUpgraded).upgrades).toEqual(['market']);
  });
});

describe('rebuilding (REQ-HUB-013)', () => {
  /** After mission 6, where the attack that was turned down damaged the upgraded clinic. */
  const damaged = win(
    withBuilding(
      afterFifth((progress) => withUpgrade(progress, 'clinic')),
      'market',
    ),
    'hostileTakeover',
  );
  const rebuilding = withRebuild(damaged, 'clinic');

  it('is offered for each damaged building, and for nothing else (AC-HUB-013.1)', () => {
    expect(damaged).toMatchObject({ upgrades: ['clinic'], damaged: ['clinic'] });
    expect(offersOf(damaged)).toMatchObject({
      buildings: ['workshop', 'bar'],
      upgrades: ['market'],
      rebuilds: ['clinic'],
    });
    for (const building of ['market', 'bar'] as const) {
      expect(withRebuild(damaged, building)).toBe(damaged);
    }
    const both = win(
      afterFifth((progress) => withBuilding(progress, 'market')),
      'runOnTheBank',
      ['market', 'clinic'],
    );
    expect(offersOf(both).rebuilds).toEqual(['clinic', 'market']);
  });

  it('is the one build of the visit, and can be changed until the mission is won (AC-HUB-013.1)', () => {
    const only = (changes: object) => ({ ...NEW_VISIT, ...changes });
    expect(rebuilding.visit).toEqual(only({ rebuild: 'clinic' }));
    expect(offersOf(rebuilding)).toEqual(offersOf(damaged));
    const built = withBuilding(rebuilding, 'bar');
    expect(built.visit).toEqual(only({ building: 'bar' }));
    expect(withRebuild(built, 'clinic').visit).toEqual(rebuilding.visit);
    const upgraded = withUpgrade(rebuilding, 'market');
    expect(upgraded.visit).toEqual(only({ upgrade: 'market' }));
    expect(withRebuild(upgraded, 'clinic').visit).toEqual(rebuilding.visit);
  });

  it('gives nothing until the next mission is won (AC-HUB-013.3)', () => {
    expect(offersOf(rebuilding).research).toEqual([
      ...FIRST_RESEARCH,
      'largerLoads',
      'fasterPumps',
    ]);
    expect(offersOf(rebuilding).miniGames).toEqual(['supplyHack']);
    expect(standingBuildingsOf(rebuilding)).toEqual(['market']);
  });

  it('brings back everything once it is won, with the upgrade (AC-HUB-013.2)', () => {
    // The attack comes again, and nothing is lost in it.
    const next = win(rebuilding, 'runOnTheBank');
    expect(next).toMatchObject({
      buildings: ['clinic', 'market'],
      upgrades: ['clinic'],
      damaged: [],
      visit: NEW_VISIT,
    });
    expect(offersOf(next).rebuilds).toEqual([]);
    expect(offersOf(next).research).toEqual(
      expect.arrayContaining(['tougherInfantry', 'tougherVehicles']),
    );
    const played = withMiniGameWon(withMiniGameStarted(next, 'implantTuning'));
    expect(bonusesOf(played)).toEqual(['strongerImplantTuning']);
    // Without rebuilding it stays as it was.
    expect(win(damaged, 'runOnTheBank').damaged).toEqual(['clinic']);
  });

  it('brings back the informant', () => {
    const bar = win(
      withUpgrade(win(withBuilding(visitAfter(3), 'bar'), 'hotEdge'), 'bar'),
      'collateral',
    );
    const chosen = withRebuild(win(bar, 'hostileTakeover'), 'bar');
    expect(hasInformant(chosen)).toBe(false);
    expect(hasInformant(win(chosen, 'assetRecovery'))).toBe(true);
  });

  describe('and an attack that is turned down a second time (AC-HUB-012.2, D-5.27)', () => {
    it('damages the first building that is not damaged already', () => {
      expect(win(damaged, 'assetRecovery').damaged).toEqual(['clinic', 'market']);
    });

    it('spares the building that is being rebuilt, which is whole afterwards (AC-HUB-013.3)', () => {
      expect(win(rebuilding, 'assetRecovery').damaged).toEqual(['market']);
    });

    it('damages nothing more when there is only one building', () => {
      const one = win(
        afterFifth((progress) => progress),
        'hostileTakeover',
      );
      expect(one.damaged).toEqual(['clinic']);
      expect(win(one, 'assetRecovery').damaged).toEqual(['clinic']);
      expect(win(withRebuild(one, 'clinic'), 'assetRecovery').damaged).toEqual([]);
      // One that is finished only then isn't there yet.
      expect(win(withBuilding(one, 'bar'), 'assetRecovery').damaged).toEqual(['clinic']);
    });

    it('damages one that was rebuilt, as any other', () => {
      // Run on the bank comes only twice, and rebuilding takes one mission. So this puts the damage
      // before the first time, in mission 7.
      const built = win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge');
      const fifth = { ...win(built, 'darkEdge'), damaged: ['clinic'] as const };
      const sixth = win(withRebuild(fifth, 'clinic'), 'collateral');
      expect(sixth.damaged).toEqual([]);
      const seventh = win(sixth, 'hostileTakeover');
      expect(seventh.damaged).toEqual(['clinic']);
      expect(win(seventh, 'assetRecovery').damaged).toEqual(['clinic']);
    });
  });

  it('is kept from an attack that is won, where the building is not on the map (AC-HUB-013.3)', () => {
    expect(win(rebuilding, 'runOnTheBank').damaged).toEqual([]);
    expect(win(rebuilding, 'runOnTheBank', ['clinic']).damaged).toEqual([]);
    expect(win(rebuilding, 'runOnTheBank', ['market']).damaged).toEqual(['market']);
  });
});

describe('the city in the harder Run on the bank (AC-WAR-010.3, 010.4)', () => {
  const built = win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge');
  // The attack comes only twice, so the damage is put before the first time, as above.
  const damaged = {
    ...win(withBuilding(built, 'market'), 'darkEdge'),
    damaged: ['clinic'] as const,
  };
  const rebuilding = withRebuild(damaged, 'clinic');
  const rebuilt = win(rebuilding, 'collateral');
  const play = (progress: CampaignProgress) =>
    createMission({
      scenario: RUN_ON_THE_BANK_HARDER,
      seed: 1,
      hubBuildings: standingBuildingsOf(progress),
    });
  const inCity = (progress: CampaignProgress) =>
    play(progress)
      .buildings.map(({ type }) => type)
      .filter((type) => HUB_BUILDINGS.some((one) => one === type));

  it('has no building that is damaged or being rebuilt, and has it again afterwards', () => {
    expect(inCity(damaged)).toEqual(['market']);
    expect(inCity(rebuilding)).toEqual(['market']);
    expect(inCity(rebuilt)).toEqual(['clinic', 'market']);
  });

  it('can lose one that was rebuilt, which is damaged again', () => {
    const state = play(rebuilt);
    tick(state);
    for (const one of state.buildings) if (one.type === 'clinic') one.health = 0;
    tick(state);
    expect(state.hubBuildingsDestroyed).toEqual(['clinic']);
    const after = win(rebuilt, 'runOnTheBank', state.hubBuildingsDestroyed);
    expect(after).toMatchObject({ buildings: ['clinic', 'market'], damaged: ['clinic'] });
    expect(offersOf(after).rebuilds).toEqual(['clinic']);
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

  describe('with an upgraded building (AC-HUB-010.3)', () => {
    const boostOf = (progress: CampaignProgress, game: MiniGame) =>
      bonusesOf(withMiniGameWon(withMiniGameStarted(progress, game)));

    it.each([
      ['clinic', 'implantTuning', 'strongerImplantTuning'],
      ['workshop', 'gridRerouting', 'strongerGridRerouting'],
      ['market', 'supplyHack', 'strongerSupplyHack'],
    ] as const)('of the %s, %s gives %s instead', (building, game, stronger) => {
      const built = win(withBuilding(visitAfter(3), building), 'hotEdge');
      expect(boostOf(built, game)).toEqual([game]);
      const upgrading = withUpgrade(built, building);
      // It isn't finished until the next mission is won (AC-HUB-010.2).
      expect(boostOf(upgrading, game)).toEqual([game]);
      const upgraded = win(upgrading, 'collateral');
      expect(boostOf(upgraded, game)).toEqual([stronger]);
      expect(bonusesOf(withMiniGameStarted(upgraded, game))).toEqual([]);
    });

    it('is as before in the games of other buildings, and while that building is damaged', () => {
      const built = win(withBuilding(visitAfter(3), 'market'), 'hotEdge');
      const withClinic = win(withBuilding(built, 'clinic'), 'collateral');
      const upgraded = { ...withClinic, upgrades: ['market'] as const };
      expect(boostOf(upgraded, 'implantTuning')).toEqual(['implantTuning']);
      expect(boostOf(upgraded, 'supplyHack')).toEqual(['strongerSupplyHack']);
      // Supply hack needs no building, so it can still be played, as without the market.
      const damaged = { ...upgraded, damaged: ['market'] as const };
      expect(boostOf(damaged, 'supplyHack')).toEqual(['supplyHack']);
    });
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
  /** The first few of a list of choices, or none of them. */
  const orNone = <T>(choices: readonly T[], most = Infinity) => [
    undefined,
    ...choices.slice(0, most),
  ];

  /**
   * Goes every way through the campaign. Every choice there can be is tried in each visit, but only
   * some of them lead on to the next, or there would be millions of ways: the first general research
   * and the last of what the buildings add, and all builds. After mission 6, only one campaign goes on
   * of those with the same city and the same missions on offer. After mission 8, only that one is tested, because
   * there are many times as many.
   */
  it('is every one that can be played', () => {
    const seen = { visits: 0, rebuilt: 0, ends: new Set<string>(), late: new Set<string>() };
    const expectPossible = (progress: CampaignProgress) => {
      if (!isPossible(progress)) expect(progress).toBe('possible');
    };
    const play = (progress: CampaignProgress) => {
      const { buildings, upgrades, damaged, statements } = progress;
      const missions = missionsAfter(statements.map(({ mission }) => mission));
      const key = JSON.stringify([statements.length, missions, buildings, upgrades, damaged]);
      const isRepeated = statements.length >= 6 && seen.late.has(key);
      if (isRepeated && statements.length >= 8) return;
      seen.visits++;
      expectPossible(progress);
      if (missions.length === 0) seen.ends.add(damaged.join());
      if (isRepeated) return;
      seen.late.add(key);
      const offers = offersOf(progress);
      for (const research of offers.research) expectPossible(withResearch(progress, research));
      for (const game of offers.miniGames) {
        const started = withMiniGameStarted(progress, game);
        expectPossible(started);
        expectPossible(withMiniGameWon(started));
      }
      const research = [...new Set([offers.research[0], offers.research.at(-1)])];
      const visits = research.flatMap((option) => {
        const known = option ? withResearch(progress, option) : progress;
        return [
          ...orNone(offers.buildings, 2).map((type) => (type ? withBuilding(known, type) : known)),
          ...offers.upgrades.map((type) => withUpgrade(known, type)),
          ...offers.rebuilds.map((type) => withRebuild(known, type)),
        ];
      });
      for (const visit of visits) expectPossible(visit);
      seen.rebuilt += offers.rebuilds.length;
      for (const visit of [...visits, progress]) {
        for (const { mission } of missions) {
          play(win(visit, mission));
          const standing = standingBuildingsOf(visit);
          if (mission !== 'runOnTheBank' || standing.length === 0) continue;
          play(win(visit, mission, standing));
          play(win(visit, mission, standing.slice(-1)));
        }
      }
    };
    play(NEW_CAMPAIGN);
    expect(seen.visits).toBeGreaterThan(5000);
    expect(seen.ends.size).toBeGreaterThan(3);
    expect(seen.rebuilt).toBeGreaterThan(100);
  });

  const third = visitAfter(3);
  const fourth = visitAfter(4);
  const fifth = visitAfter(5);
  const sixth = visitAfter(6);
  const ninth = visitAfter(9);
  const visit = (changes: Partial<CampaignProgress['visit']>) => ({ ...NEW_VISIT, ...changes });
  /** After mission 6, with two buildings that stood in it and a bar that was under construction. */
  const endOf = (mission: CampaignMission) =>
    win(
      withBuilding(
        afterFifth((progress) => withBuilding(progress, 'market')),
        'bar',
      ),
      mission,
    );

  it('is one whose first building was built late enough to escape the damage', () => {
    const late = { ...sixth, buildings: ['clinic'] as const };
    // Finished before mission 6, or by winning it.
    expect(isPossible({ ...late, damaged: ['clinic'] })).toBe(true);
    expect(isPossible({ ...late, damaged: [] })).toBe(true);
  });

  /** After mission 7, with Run on the bank turned down for mission 6 and won as mission 7. */
  const afterAttack = win(win(fifth, 'hostileTakeover'), 'runOnTheBank');

  it('is one in which everything is whole after an attack that was turned down, if a visit rebuilt it', () => {
    // Four visits: three builds, and the one that rebuilt the clinic.
    const rebuilt: CampaignProgress = {
      ...afterAttack,
      buildings: ['clinic', 'market'],
      upgrades: ['clinic'],
    };
    expect(isPossible(rebuilt)).toBe(true);
    expect(isPossible({ ...rebuilt, damaged: ['clinic'] })).toBe(true);
    // With four builds there was no visit left for it.
    const full: CampaignProgress = { ...rebuilt, buildings: ['clinic', 'market', 'bar'] };
    expect(isPossible(full)).toBe(false);
    expect(isPossible({ ...full, damaged: ['clinic'] })).toBe(true);
  });

  it.each<[string, CampaignProgress]>([
    ['a mission out of turn', { ...third, statements: third.statements.slice(1) }],
    [
      'a mission after the last',
      { ...ninth, statements: [...ninth.statements, { mission: 'throughTheGardens' }] },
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
    ['an upgrade of a building that is not there', { ...fourth, visit: visit({ upgrade: 'bar' }) }],
    [
      'an upgrade of the building that is under construction',
      { ...third, visit: visit({ building: 'bar', upgrade: 'bar' }) },
    ],
    [
      'a new building and an upgrade in one visit',
      { ...fourth, buildings: ['clinic'], visit: visit({ building: 'bar', upgrade: 'clinic' }) },
    ],
    [
      'a building and its upgrade from one visit',
      { ...fourth, buildings: ['clinic'], upgrades: ['clinic'] },
    ],
    [
      'two buildings and an upgrade from two visits',
      { ...fifth, buildings: ['clinic', 'bar'], upgrades: ['clinic'] },
    ],
    [
      'the same upgrade twice',
      { ...fifth, buildings: ['bar'], upgrades: ['bar'], visit: visit({ upgrade: 'bar' }) },
    ],
    [
      'advanced research without the upgrade',
      { ...fifth, buildings: ['clinic'], visit: visit({ research: 'fasterTraining' }) },
    ],
    [
      'advanced research from before the upgrade was finished',
      { ...fifth, buildings: ['clinic'], upgrades: ['clinic'], research: ['fasterTraining'] },
    ],
    ['damage before the city was attacked', { ...fifth, buildings: ['bar'], damaged: ['bar'] }],
    ['no damage from an attack that was turned down', { ...endOf('hostileTakeover'), damaged: [] }],
    [
      'damage to another building than the first by an attack that was turned down',
      { ...endOf('hostileTakeover'), damaged: ['market'] },
    ],
    [
      'damage to a building that was under construction in the attack',
      { ...endOf('runOnTheBank'), damaged: ['bar'] },
    ],
    ['damage to a building that is not there', { ...endOf('runOnTheBank'), damaged: ['workshop'] }],
    [
      'rebuilding what is not damaged',
      { ...endOf('runOnTheBank'), visit: visit({ rebuild: 'bar' }) },
    ],
    [
      'rebuilding and a new building in one visit',
      {
        ...endOf('hostileTakeover'),
        visit: visit({ rebuild: 'clinic', building: 'workshop' }),
      },
    ],
    [
      'rebuilding and an upgrade in one visit',
      { ...endOf('hostileTakeover'), visit: visit({ rebuild: 'clinic', upgrade: 'market' }) },
    ],
    ['mission 9 turned down', { ...ninth, turnedDown: 'throughTheGardens' }],
    ['research after the last mission', { ...ninth, visit: visit({ research: 'strongerWalls' }) }],
    ['a building after the last mission', { ...ninth, visit: visit({ building: 'clinic' }) }],
    [
      'rebuilding after the last mission',
      {
        ...ninth,
        buildings: ['clinic'],
        damaged: ['clinic'],
        visit: visit({ rebuild: 'clinic' }),
      },
    ],
  ])('is not one with %s', (_, progress) => {
    expect(isPossible(progress)).toBe(false);
  });
});

describe('the informant', () => {
  it('is there once the bar is upgraded, unless it is damaged (AC-HUB-011.4, 012.3)', () => {
    const inFourth = win(withBuilding(visitAfter(3), 'bar'), 'hotEdge');
    expect(hasInformant(inFourth)).toBe(false);
    const chosen = withUpgrade(inFourth, 'bar');
    expect(hasInformant(chosen)).toBe(false);
    const fifth = win(chosen, 'collateral');
    expect(hasInformant(fifth)).toBe(true);
    expect(hasInformant(win(fifth, 'hostileTakeover'))).toBe(false);
  });
});

describe('puzzleSizeOf', () => {
  it.each([
    [0, 'small'],
    [4, 'small'],
    [5, 'medium'],
    [6, 'medium'],
  ] as const)('gives the size after %i missions won (AC-HUB-008.5)', (won, size) => {
    expect(puzzleSizeOf(won)).toBe(size);
  });
});

describe('buildingAtRiskOf', () => {
  const both = win(
    withBuilding(win(withBuilding(visitAfter(3), 'clinic'), 'hotEdge'), 'bar'),
    'collateral',
  );

  it('is the one finished first of those that are not damaged, or nothing (D-5.27)', () => {
    expect(buildingAtRiskOf(visitAfter(5))).toBeNull();
    expect(buildingAtRiskOf(both)).toBe('clinic');
    const damaged = { ...both, damaged: ['clinic'] as const };
    expect(buildingAtRiskOf(damaged)).toBe('bar');
    expect(buildingAtRiskOf({ ...both, damaged: ['clinic', 'bar'] })).toBeNull();
    // Still damaged while it is rebuilt, and what is under construction isn't there yet.
    expect(buildingAtRiskOf(withRebuild(damaged, 'clinic'))).toBe('bar');
    expect(buildingAtRiskOf(withBuilding(visitAfter(5), 'market'))).toBeNull();
  });

  it('is the one that is damaged by turning down Run on the bank', () => {
    const damaged = { ...both, damaged: ['clinic'] as const };
    expect(win(damaged, 'hostileTakeover').damaged).toEqual(['clinic', buildingAtRiskOf(damaged)]);
  });
});
