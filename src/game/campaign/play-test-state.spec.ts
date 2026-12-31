import { describe, expect, it } from 'vitest';
import { DEV_SCENARIOS } from '../scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../scenarios/scenario';
import {
  firstStateOf,
  type PlayTestState,
  playTestOptionsOf,
  progressWith,
  withoutPlayTestBuildings,
  withPlayTestBoost,
  withPlayTestBuilding,
  withPlayTestResearch,
  withPlayTestUpgrade,
} from './play-test-state';
import { type CampaignMission, missionsAfter } from './missions';
import {
  ADVANCED_RESEARCH,
  type AdvancedResearch,
  type BasicResearch,
  bonusesOf,
  boostsOf,
  type CampaignProgress,
  HUB_BUILDINGS,
  type HubBuilding,
  isPossible,
  type MiniGame,
  NEW_CAMPAIGN,
  offersOf,
  type Research,
  RESEARCH,
  RESEARCH_BUILDINGS,
  standingBuildingsOf,
  withBuilding,
  withMissionWon,
  withRebuild,
  withUpgrade,
} from './visit';

const NOTHING: PlayTestState = { research: [], buildings: [], upgrades: [], boost: null };
const GENERAL: readonly BasicResearch[] = ['flareProtection', 'strongerWalls'];
const isAdvanced = (id: Research): id is AdvancedResearch => Object.hasOwn(ADVANCED_RESEARCH, id);

const FOURTH = ['hotEdge', 'darkEdge'];
const FIFTH = ['collateral', 'hotEdge, harder', 'darkEdge, harder'];
const FROM_THIRD = ['foundation', ...FOURTH, ...FIFTH];

/** The scenario of a mission, such as `hotEdge` or `hotEdge, harder`. */
function mission(name: string): Scenario {
  const found = Object.values(SCENARIOS).find(
    ({ story, harder }) => `${story ?? ''}${harder ? ', harder' : ''}` === name,
  );
  if (!found) throw new Error(`no ${name}`);
  return found;
}

/** The earliest number of each mission, which a play test takes it to have (AC-WAR-005.6). */
const EARLIEST: Readonly<Record<string, number>> = {
  foundation: 3,
  hotEdge: 4,
  darkEdge: 4,
  collateral: 5,
  'hotEdge, harder': 5,
  'darkEdge, harder': 5,
  runOnTheBank: 6,
  hostileTakeover: 6,
  'collateral, harder': 6,
  assetRecovery: 7,
  'hostileTakeover, harder': 7,
  'runOnTheBank, harder': 7,
  bigStrike: 8,
  shortSupply: 8,
  'assetRecovery, harder': 8,
  shockTreatment: 9,
  throughTheGardens: 9,
};

const nameOf = ({ story, harder }: { story?: string | undefined; harder?: boolean | undefined }) =>
  `${story ?? ''}${harder ? ', harder' : ''}`;

/** A scenario of its own for a mission that may not be in the game yet. */
function later(story: CampaignMission, harder?: true): Scenario {
  return { ...mission('collateral'), name: `later-${story}`, story, ...(harder && { harder }) };
}

const SIXTH: readonly Scenario[] = [
  later('hostileTakeover'),
  later('runOnTheBank'),
  later('collateral', true),
];

const NINTH: readonly Scenario[] = [later('shockTreatment'), later('throughTheGardens')];

/** Missions 7 to 9, which have so much to choose from that they are compared by their limits. */
const LATE: readonly Scenario[] = [
  later('assetRecovery'),
  later('hostileTakeover', true),
  later('runOnTheBank', true),
  later('bigStrike'),
  later('shortSupply'),
  later('assetRecovery', true),
  ...NINTH,
];

/** A state as text, in which the order of what was chosen doesn't count. */
const keyOf = ({ research, buildings, upgrades, boost }: PlayTestState) =>
  JSON.stringify([[...research].sort(), [...buildings].sort(), [...upgrades].sort(), boost]);

const ALL_RESEARCH = Object.keys({ ...RESEARCH, ...ADVANCED_RESEARCH }) as Research[];
const bitOf = (id: Research) => 1 << ALL_RESEARCH.indexOf(id);
const namesOf = (mask: number) => ALL_RESEARCH.filter((id) => (mask & bitOf(id)) !== 0);
const NEEDS = { ...RESEARCH, ...ADVANCED_RESEARCH };

/** All that players can have with these buildings and upgrades: each research with each boost. */
interface Kit {
  readonly buildings: readonly HubBuilding[];
  readonly upgrades: readonly HubBuilding[];
  /** The sets of research, each as bits. */
  readonly research: Set<number>;
  readonly boosts: Set<MiniGame | null>;
}

/** Campaigns that can't be told apart by what comes after them, but for their research. */
interface Campaigns {
  /** One of them, without its research. */
  readonly progress: CampaignProgress;
  /** The sets of research that they have, each as bits. */
  readonly research: Set<number>;
}

/** The sets of research after a visit, in which one more may or may not be done. */
function studied(research: ReadonlySet<number>, offered: readonly Research[]): Set<number> {
  const after = new Set(research);
  for (const mask of research) for (const id of offered) after.add(mask | bitOf(id));
  return after;
}

const levels: Campaigns[][] = [[{ progress: NEW_CAMPAIGN, research: new Set([0]) }]];

/**
 * Every campaign before the mission of this number, with every choice in every visit. Research changes
 * nothing but itself, so it is collected apart from the rest, which keeps this small.
 */
function campaignsBefore(number: number): readonly Campaigns[] {
  for (let level = levels.length; level < number; level++) {
    const next = new Map<string, Campaigns>();
    for (const { progress, research } of levels[level - 1] ?? []) {
      const offers = offersOf(progress);
      const after = studied(research, offers.research);
      const visits = [
        progress,
        ...offers.buildings.map((id) => withBuilding(progress, id)),
        ...offers.upgrades.map((id) => withUpgrade(progress, id)),
        ...offers.rebuilds.map((id) => withRebuild(progress, id)),
      ];
      for (const { mission } of missionsAfter(progress.statements.map(({ mission }) => mission))) {
        for (const visit of visits) {
          const won = withMissionWon(visit, mission);
          const then = { ...won, statements: [...won.statements, { mission }] };
          const key = JSON.stringify([
            missionsAfter(then.statements.map(({ mission }) => mission)),
            then.buildings,
            [...then.upgrades].sort(),
            then.damaged,
          ]);
          const found = next.get(key) ?? { progress: then, research: new Set<number>() };
          after.forEach((mask) => found.research.add(mask));
          next.set(key, found);
        }
      }
    }
    levels.push([...next.values()]);
  }
  return levels[number - 1] ?? [];
}

const kitKey = ({ buildings, upgrades }: Pick<PlayTestState, 'buildings' | 'upgrades'>) =>
  JSON.stringify([[...buildings].sort(), [...upgrades].sort()]);

const kitsByName = new Map<string, readonly Kit[]>();

/**
 * What players can have in a mission, found by playing every campaign up to its earliest number with
 * every choice in every visit. It knows nothing about how the dialog finds it. Damage counts only
 * for the harder Run on the bank, which can't be had without the attack that was turned down, and
 * what is damaged gives nothing there. The bar gives nothing to a mission, so it is left out before
 * mission 6, and its upgrade everywhere.
 */
function kitsIn(scenario: Scenario): readonly Kit[] {
  const name = nameOf(scenario);
  const known = kitsByName.get(name);
  if (known) return known;
  const number = EARLIEST[name];
  if (!number) throw new Error(`no number for ${name}`);
  const kits = new Map<string, Kit>();
  for (const { progress, research } of campaignsBefore(number)) {
    const { damaged } = progress;
    if (damaged.length > 0 && name !== 'runOnTheBank, harder') continue;
    const offered = missionsAfter(progress.statements.map(({ mission }) => mission));
    if (!offered.some((one) => nameOf({ ...one, story: one.mission }) === name)) continue;
    const offers = offersOf(progress);
    const buildings = standingBuildingsOf(progress);
    const upgrades = progress.upgrades.filter((id) => !damaged.includes(id));
    if (upgrades.includes('bar') || (number < 6 && buildings.includes('bar'))) continue;
    const key = kitKey({ buildings, upgrades });
    const kit = kits.get(key) ?? {
      buildings,
      upgrades,
      research: new Set<number>(),
      boosts: new Set<MiniGame | null>([null]),
    };
    const ofDamaged = ALL_RESEARCH.filter((id) => damaged.some((other) => other === NEEDS[id]));
    for (const mask of studied(research, offers.research)) {
      if (ofDamaged.every((id) => (mask & bitOf(id)) === 0)) kit.research.add(mask);
    }
    offers.miniGames.forEach((game) => kit.boosts.add(game));
    kits.set(key, kit);
  }
  const found = [...kits.values()];
  kitsByName.set(name, found);
  return found;
}

/** Each thing that players can have in a mission. Far too many after mission 6. */
function possibleIn(scenario: Scenario): PlayTestState[] {
  return kitsIn(scenario).flatMap(({ buildings, upgrades, research, boosts }) =>
    [...research].flatMap((mask) =>
      [...boosts].map((boost) => ({ research: namesOf(mask), buildings, upgrades, boost })),
    ),
  );
}

/** The largest sets, in which there is room for no other research. */
const maximalOf = (research: ReadonlySet<number>) =>
  [...research].filter((mask) =>
    ALL_RESEARCH.every((id) => (mask & bitOf(id)) !== 0 || !research.has(mask | bitOf(id))),
  );

/** The smallest sets that can't be had: each would be possible without any one of its research. */
function minimalMissingFrom(research: ReadonlySet<number>): number[] {
  const missing = new Set<number>();
  for (const mask of research) {
    for (const id of ALL_RESEARCH) {
      const more = mask | bitOf(id);
      if (research.has(more)) continue;
      if (namesOf(more).every((other) => research.has(more & ~bitOf(other)))) missing.add(more);
    }
  }
  return [...missing];
}

/** Everything that pressing the cards of the dialog leads to. */
function reachable(scenario: Scenario): PlayTestState[] {
  const first = firstStateOf(scenario);
  if (!first) throw new Error('nothing to choose');
  const seen = new Map<string, PlayTestState>();
  const waiting = [first];
  for (let state = waiting.pop(); state; state = waiting.pop()) {
    const key = keyOf(state);
    if (seen.has(key)) continue;
    seen.set(key, state);
    const now = state;
    const options = playTestOptionsOf(scenario, now);
    waiting.push(
      ...options.research.map((id) => withPlayTestResearch(scenario, now, id)),
      { ...now, research: [] },
      ...options.buildings.map((id) => withPlayTestBuilding(scenario, now, id)),
      ...options.upgrades.map((id) => withPlayTestUpgrade(scenario, now, id)),
      withoutPlayTestBuildings(scenario, now),
      ...[null, ...options.boosts].map((id) => withPlayTestBoost(now, id)),
    );
  }
  return [...seen.values()];
}

describe('what can be chosen for a play test (AC-APP-010.2)', () => {
  it('is one general research in mission 3', () => {
    const foundation = mission('foundation');
    expect(playTestOptionsOf(foundation, NOTHING)).toEqual({
      research: GENERAL,
      buildings: [],
      upgrades: [],
      boosts: [],
    });
    expect(possibleIn(foundation).map(({ research }) => research)).toHaveLength(3);
  });

  it.each(FOURTH)('is both of them and the supply hack in %s', (name) => {
    expect(playTestOptionsOf(mission(name), NOTHING)).toEqual({
      research: GENERAL,
      buildings: [],
      upgrades: [],
      boosts: ['supplyHack'],
    });
    // Any of the four sets of research, with and without the boost.
    expect(possibleIn(mission(name))).toHaveLength(4 * 2);
  });

  describe.each(FIFTH)('in %s', (name) => {
    it.each([
      [[], [], ['supplyHack']],
      [['clinic'], ['tougherInfantry', 'sharperInfantry'], ['supplyHack', 'implantTuning']],
      [['workshop'], ['strongerTurrets', 'productivePlants'], ['supplyHack', 'gridRerouting']],
      [['market'], ['largerLoads', 'fasterPumps'], ['supplyHack']],
    ] as const)('is what the building adds: %s', (buildings, research, boosts) => {
      expect(playTestOptionsOf(mission(name), { ...NOTHING, buildings })).toEqual({
        research: [...GENERAL, ...research],
        buildings: RESEARCH_BUILDINGS,
        upgrades: [],
        boosts,
      });
    });

    it('is both general ones and only one of the building', () => {
      const possible = possibleIn(mission(name));
      // Any of the general ones, with nothing or one of the two of the building, and a boost.
      expect(possible).toHaveLength(4 * (1 * 2 + 3 * 3 + 3 * 3 + 3 * 2));
      for (const { research } of possible) {
        expect(
          research.filter((id) => RESEARCH[id as BasicResearch] !== null).length,
        ).toBeLessThanOrEqual(1);
      }
    });
  });

  it('is nothing in missions 1 and 2, the practice battle and the development scenarios (AC-APP-010.1)', () => {
    const others = [
      mission('arrivalFee'),
      mission('firstInstalment'),
      mission(''),
      ...Object.values(DEV_SCENARIOS),
    ];
    for (const scenario of others) expect(firstStateOf(scenario)).toBeUndefined();
    const withChoice = Object.values(SCENARIOS).filter((scenario) => firstStateOf(scenario));
    expect(withChoice).toHaveLength(FROM_THIRD.length + 11);
  });
});

describe('what can be chosen for mission 6 (AC-APP-010.7)', () => {
  const scenario = later('runOnTheBank');
  const two = { ...NOTHING, buildings: ['clinic', 'market'] } as const;

  it.each(SIXTH.map((one) => [one.name, one] as const))(
    'offers the buildings, their upgrades and the boosts in %s',
    (_, one) => {
      expect(playTestOptionsOf(one, NOTHING)).toEqual({
        research: GENERAL,
        buildings: HUB_BUILDINGS,
        upgrades: RESEARCH_BUILDINGS,
        boosts: ['supplyHack'],
      });
    },
  );

  it('offers what two buildings add, and no advanced research', () => {
    const options = playTestOptionsOf(scenario, two);
    expect(options.research).toEqual([
      ...GENERAL,
      'tougherInfantry',
      'sharperInfantry',
      'largerLoads',
      'fasterPumps',
    ]);
    expect(options.boosts).toEqual(['supplyHack', 'implantTuning']);
  });

  it('offers the advanced research of an upgraded building', () => {
    const upgraded = { ...NOTHING, buildings: ['workshop'], upgrades: ['workshop'] } as const;
    expect(playTestOptionsOf(scenario, upgraded).research).toEqual([
      ...GENERAL,
      'strongerTurrets',
      'productivePlants',
      'tougherBuildings',
      'longerOvercharge',
    ]);
  });

  it('allows four research options, at most one of them advanced', () => {
    const possible = possibleIn(scenario);
    expect(Math.max(...possible.map(({ research }) => research.length))).toBe(4);
    expect(Math.max(...possible.map(({ research }) => research.filter(isAdvanced).length))).toBe(1);
  });

  it('allows two buildings or one with its upgrade', () => {
    const possible = possibleIn(scenario);
    for (const { buildings, upgrades } of possible) {
      expect(buildings.length + upgrades.length).toBeLessThanOrEqual(2);
    }
  });

  it('gives the stronger boost of an upgraded building', () => {
    const state = {
      ...NOTHING,
      buildings: ['market'],
      upgrades: ['market'],
      boost: 'supplyHack',
    } as const;
    const progress = progressWith(scenario, state);
    expect(progress && bonusesOf(progress)).toEqual(['strongerSupplyHack']);
  });
});

describe('the campaign made of the choice', () => {
  it('is a new campaign before the first mission, where nothing can be chosen', () => {
    expect(progressWith(mission('arrivalFee'), NOTHING)).toEqual(NEW_CAMPAIGN);
  });

  const all = [...FROM_THIRD.map(mission), ...SIXTH].map((one) => [one.name, one] as const);

  it.each(all)('is possible for %s, and gives exactly what was chosen', (_, scenario) => {
    for (const state of possibleIn(scenario)) {
      const progress = progressWith(scenario, state);
      if (!progress || !isPossible(progress)) throw new Error(JSON.stringify(state));
      expectChosen(progress, state);
    }
  });

  // The largest of each kit stand for the rest, which only leaves things out.
  it.each(LATE.map((one) => [one.name, one] as const))(
    'gives exactly what was chosen in %s, for the most that can be',
    (_, scenario) => {
      for (const { buildings, upgrades, research, boosts } of kitsIn(scenario)) {
        const [most] = maximalOf(research);
        for (const boost of boosts) {
          const state = { research: namesOf(most ?? 0), buildings, upgrades, boost };
          const progress = progressWith(scenario, state);
          if (!progress || !isPossible(progress)) throw new Error(JSON.stringify(state));
          expectChosen(progress, state);
        }
      }
    },
  );

  function expectChosen(progress: CampaignProgress, state: PlayTestState) {
    const { boost } = state;
    const chosen = [...state.research, ...(boost ? [boostsOf(progress)[boost]] : [])];
    expect([...bonusesOf(progress)].sort()).toEqual(chosen.sort());
    expect([...standingBuildingsOf(progress)].sort()).toEqual([...state.buildings].sort());
    expect([...progress.upgrades].sort()).toEqual([...state.upgrades].sort());
  }

  it('is nothing for what no campaign can have', () => {
    const collateral = mission('collateral');
    const never: PlayTestState[] = [
      { ...NOTHING, buildings: ['clinic', 'market'] },
      { ...NOTHING, buildings: ['clinic'], upgrades: ['clinic'] },
      { ...NOTHING, research: ['tougherInfantry'] },
      { ...NOTHING, boost: 'implantTuning' },
    ];
    for (const state of never) expect(progressWith(collateral, state)).toBeUndefined();
  });
});

describe('choosing for a play test (AC-APP-010.3)', () => {
  const foundation = mission('foundation');
  const collateral = mission('collateral');
  const six = later('hostileTakeover');

  it('starts with the general research that fits, and no building or boost (AC-APP-010.4)', () => {
    expect(firstStateOf(foundation)).toEqual({ ...NOTHING, research: ['flareProtection'] });
    for (const scenario of [...[...FOURTH, ...FIFTH].map(mission), ...SIXTH, ...LATE]) {
      expect(firstStateOf(scenario)).toEqual({ ...NOTHING, research: GENERAL });
    }
  });

  it('puts research in the place of what it is not possible with', () => {
    const flares = { ...NOTHING, research: ['flareProtection'] } as const;
    expect(withPlayTestResearch(foundation, flares, 'strongerWalls').research).toEqual([
      'strongerWalls',
    ]);
    const clinic = {
      ...NOTHING,
      buildings: ['clinic'],
      research: [...GENERAL, 'tougherInfantry'],
    } as const;
    expect(withPlayTestResearch(collateral, clinic, 'sharperInfantry').research).toEqual([
      ...GENERAL,
      'sharperInfantry',
    ]);
  });

  it('takes research away that is chosen again', () => {
    const both = { ...NOTHING, research: GENERAL };
    expect(withPlayTestResearch(collateral, both, 'flareProtection').research).toEqual([
      'strongerWalls',
    ]);
  });

  it('puts one advanced research in the place of the other', () => {
    const state = {
      ...NOTHING,
      buildings: ['clinic'],
      upgrades: ['clinic'],
      research: [...GENERAL, 'tougherInfantry', 'tougherVehicles'],
    } as const;
    expect(withPlayTestResearch(six, state, 'fasterTraining').research).toEqual([
      ...GENERAL,
      'tougherInfantry',
      'fasterTraining',
    ]);
  });

  it('takes a building away that is chosen again, with what belongs to it', () => {
    const clinic = {
      research: [...GENERAL, 'tougherInfantry'],
      buildings: ['clinic'],
      upgrades: [],
      boost: 'implantTuning',
    } as const;
    expect(withPlayTestBuilding(collateral, clinic, 'clinic')).toEqual({
      ...NOTHING,
      research: GENERAL,
    });
    expect(withoutPlayTestBuildings(collateral, clinic)).toEqual({
      ...NOTHING,
      research: GENERAL,
    });
  });

  it('puts a building in the place of the one before where only one fits', () => {
    const clinic = {
      research: [...GENERAL, 'tougherInfantry'],
      buildings: ['clinic'],
      upgrades: [],
      boost: 'implantTuning',
    } as const;
    expect(withPlayTestBuilding(collateral, clinic, 'workshop')).toEqual({
      ...NOTHING,
      research: GENERAL,
      buildings: ['workshop'],
    });
  });

  it('puts a third building in the place of the one that was chosen first', () => {
    const state = {
      ...NOTHING,
      buildings: ['clinic', 'workshop'],
      research: ['tougherInfantry', 'strongerTurrets'],
    } as const;
    expect(withPlayTestBuilding(six, state, 'market')).toEqual({
      ...NOTHING,
      buildings: ['workshop', 'market'],
      research: ['strongerTurrets'],
    });
  });

  it('takes an upgrade away to make way for a second building, and keeps the first', () => {
    const state = {
      ...NOTHING,
      buildings: ['clinic'],
      upgrades: ['clinic'],
      research: ['tougherInfantry', 'tougherVehicles'],
      boost: 'implantTuning',
    } as const;
    expect(withPlayTestBuilding(six, state, 'bar')).toEqual({
      ...state,
      buildings: ['clinic', 'bar'],
      upgrades: [],
      research: ['tougherInfantry'],
    });
  });

  it('upgrades a building in the place of the other, and takes the upgrade away again', () => {
    const state = {
      ...NOTHING,
      buildings: ['clinic', 'market'],
      research: ['tougherInfantry', 'largerLoads'],
    } as const;
    const upgraded = withPlayTestUpgrade(six, state, 'market');
    expect(upgraded).toEqual({
      ...NOTHING,
      buildings: ['market'],
      upgrades: ['market'],
      research: ['largerLoads'],
    });
    expect(withPlayTestUpgrade(six, upgraded, 'market')).toEqual({ ...upgraded, upgrades: [] });
  });

  it('brings the building with its upgrade, in the place of another upgrade', () => {
    const state = { ...NOTHING, buildings: ['clinic'], upgrades: ['clinic'] } as const;
    expect(withPlayTestUpgrade(six, state, 'workshop')).toEqual({
      ...NOTHING,
      buildings: ['workshop'],
      upgrades: ['workshop'],
    });
  });

  it('keeps a boost that needs no building', () => {
    const state = withPlayTestBoost({ ...NOTHING, buildings: ['clinic'] }, 'supplyHack');
    expect(withPlayTestBuilding(collateral, state, 'market').boost).toBe('supplyHack');
    expect(withPlayTestBoost(state, null).boost).toBeNull();
  });

  it.each([...FROM_THIRD.map(mission), ...SIXTH].map((one) => [one.name, one] as const))(
    'leads to everything that is possible in %s, and to nothing else',
    (_, scenario) => {
      expect(reachable(scenario).map(keyOf).sort()).toEqual(possibleIn(scenario).map(keyOf).sort());
    },
  );
});

describe('what can be chosen for missions 7 to 9 (AC-APP-010.8, 010.9)', () => {
  it.each(LATE.map((one) => [nameOf(one), one] as const))(
    'allows as much in %s as its number gives',
    (name, scenario) => {
      const kits = kitsIn(scenario);
      const builds = Math.max(
        ...kits.map(({ buildings, upgrades }) => buildings.length + upgrades.length),
      );
      const research = Math.max(
        ...kits.flatMap((kit) => [...kit.research].map((mask) => namesOf(mask).length)),
      );
      const number = EARLIEST[name] ?? 0;
      // The attack that was turned down damaged a building. So there is one build fewer, and one
      // research fewer, because for a visit only that building's research was new.
      const lost = name === 'runOnTheBank, harder' ? 1 : 0;
      expect([research, builds]).toEqual([number - 2 - lost, number - 4 - lost]);
    },
  );

  it('offers two builds for the harder Run on the bank, also of two buildings', () => {
    const scenario = later('runOnTheBank', true);
    const two = { ...NOTHING, buildings: ['clinic', 'market'] } as const;
    const progress = progressWith(scenario, two);
    expect(progress && standingBuildingsOf(progress)).toEqual(two.buildings);
    expect(progress?.damaged).toHaveLength(1);
    // Two research options of one building, which takes two visits after it is finished.
    const both = { ...two, research: ['tougherInfantry', 'sharperInfantry'] } as const;
    expect(progressWith(scenario, both)).toBeDefined();
    const three = { ...NOTHING, buildings: ['clinic', 'market', 'bar'] } as const;
    expect(progressWith(scenario, three)).toBeUndefined();
  });

  it('offers no research of the damaged building, which is not among the choices', () => {
    const scenario = later('runOnTheBank', true);
    const all = { ...NOTHING, buildings: ['workshop', 'market'] } as const;
    const { research, boosts } = playTestOptionsOf(scenario, all);
    expect(research).not.toContain('tougherInfantry');
    expect(boosts).not.toContain('implantTuning');
  });

  it('takes only as much away as it must to make way, upgrades first', () => {
    const eight = later('bigStrike');
    const state = {
      ...NOTHING,
      buildings: ['clinic', 'workshop'],
      upgrades: ['clinic', 'workshop'],
    } as const;
    expect(withPlayTestBuilding(eight, state, 'market')).toEqual({
      ...NOTHING,
      buildings: ['clinic', 'workshop', 'market'],
      upgrades: ['workshop'],
    });
    expect(withPlayTestUpgrade(eight, state, 'market')).toEqual({
      ...NOTHING,
      buildings: ['clinic', 'workshop', 'market'],
      upgrades: ['market'],
    });
    const full = {
      ...NOTHING,
      buildings: ['clinic', 'workshop', 'market', 'bar'],
    } as const;
    expect(withPlayTestUpgrade(eight, full, 'market')).toEqual({
      ...NOTHING,
      buildings: ['workshop', 'market', 'bar'],
      upgrades: ['market'],
    });
  });

  // The buildings and upgrades, which are few, are followed card by card.
  it.each(LATE.map((one) => [nameOf(one), one] as const))(
    'leads to every building and upgrade that is possible in %s, and to nothing else',
    (_, scenario) => {
      const seen = new Map<string, PlayTestState>();
      const waiting: PlayTestState[] = [NOTHING];
      for (let state = waiting.pop(); state; state = waiting.pop()) {
        const key = kitKey(state);
        if (seen.has(key)) continue;
        seen.set(key, state);
        const now = state;
        const options = playTestOptionsOf(scenario, now);
        waiting.push(
          ...options.buildings.map((id) => withPlayTestBuilding(scenario, now, id)),
          ...options.upgrades.map((id) => withPlayTestUpgrade(scenario, now, id)),
          withoutPlayTestBuildings(scenario, now),
        );
      }
      const kits = new Map(kitsIn(scenario).map((kit) => [kitKey(kit), kit]));
      expect([...seen.keys()].sort()).toEqual([...kits.keys()].sort());

      // What was chosen beside them is kept only as far as it fits: tried with one large set of each.
      for (const { buildings, upgrades, research, boosts } of kits.values()) {
        const [most] = maximalOf(research);
        const now = {
          buildings,
          upgrades,
          research: namesOf(most ?? 0),
          boost: [...boosts].at(-1) ?? null,
        };
        const options = playTestOptionsOf(scenario, now);
        for (const next of [
          ...options.buildings.map((id) => withPlayTestBuilding(scenario, now, id)),
          ...options.upgrades.map((id) => withPlayTestUpgrade(scenario, now, id)),
        ]) {
          const kit = kits.get(kitKey(next));
          const mask = next.research.reduce((all, id) => all | bitOf(id), 0);
          expect(kit?.research.has(mask) && kit.boosts.has(next.boost)).toBe(true);
        }
      }
    },
  );

  // There are too many sets of research to try each. Leaving one out is always possible, in the
  // dialog as in a campaign. So if the largest sets are possible and the smallest ones that a campaign
  // can't have are not, then the two agree on every set. The boosts don't depend on the research.
  it.each(LATE.map((one) => [nameOf(one), one] as const))(
    'leads to every research and boost that is possible in %s, and to nothing else',
    (_, scenario) => {
      for (const { buildings, upgrades, research, boosts } of kitsIn(scenario)) {
        const kit = { ...NOTHING, buildings, upgrades };
        const options = playTestOptionsOf(scenario, kit);
        const offered = namesOf([...research].reduce((all, mask) => all | mask, 0));
        expect([...options.research].sort()).toEqual([...offered].sort());
        expect(new Set([null, ...options.boosts])).toEqual(boosts);

        for (const mask of minimalMissingFrom(research)) {
          expect(progressWith(scenario, { ...kit, research: namesOf(mask) })).toBeUndefined();
        }
        for (const mask of maximalOf(research)) {
          const pressed = namesOf(mask).reduce<PlayTestState>(
            (state, id) => withPlayTestResearch(scenario, state, id),
            kit,
          );
          expect(pressed.research).toEqual(namesOf(mask));
        }
        // A card that isn't picked always does something.
        const [most] = maximalOf(research);
        const full = { ...kit, research: namesOf(most ?? 0) };
        for (const id of options.research.filter((other) => !full.research.includes(other))) {
          expect(withPlayTestResearch(scenario, full, id).research).toContain(id);
        }
      }
    },
  );
});

describe('what can be chosen for mission 9 (AC-APP-010.9)', () => {
  const ALL_BUILDS = { ...NOTHING, buildings: HUB_BUILDINGS, upgrades: ['clinic'] } as const;

  it.each(NINTH.map((one) => [nameOf(one), one] as const))(
    'allows five builds in %s, on a way without a turned down attack on the city',
    (_, scenario) => {
      const progress = progressWith(scenario, ALL_BUILDS);
      expect(progress?.statements).toHaveLength(8);
      expect(progress?.damaged).toEqual([]);
      expect(progress && standingBuildingsOf(progress)).toEqual(HUB_BUILDINGS);
      expect(progress?.upgrades).toEqual(['clinic']);
      const six = { ...ALL_BUILDS, upgrades: ['clinic', 'workshop'] } as const;
      expect(progressWith(scenario, six)).toBeUndefined();
    },
  );

  it.each(NINTH.map((one) => [nameOf(one), one] as const))(
    'allows seven research options in %s',
    (_, scenario) => {
      const seven = {
        ...ALL_BUILDS,
        research: [
          ...GENERAL,
          'tougherInfantry',
          'sharperInfantry',
          'tougherVehicles',
          'fasterTraining',
          'strongerTurrets',
        ],
      } as const;
      const progress = progressWith(scenario, seven);
      expect(progress && bonusesOf(progress)).toHaveLength(7);
      const eight = { ...seven, research: [...seven.research, 'largerLoads'] } as const;
      expect(progressWith(scenario, eight)).toBeUndefined();
    },
  );

  it('has no harder version', () => {
    for (const story of ['shockTreatment', 'throughTheGardens'] as const) {
      expect(firstStateOf(later(story, true))).toBeUndefined();
    }
  });
});
