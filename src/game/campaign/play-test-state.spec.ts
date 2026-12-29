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
  isPossible,
  NEW_CAMPAIGN,
  offersOf,
  type Research,
  RESEARCH,
  RESEARCH_BUILDINGS,
  withBuilding,
  withMiniGameStarted,
  withMiniGameWon,
  withMissionWon,
  withResearch,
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

const SIXTH_MISSION = 6;

/** Scenarios of their own for the missions of mission 6, which aren't in the game yet. */
const SIXTH: readonly Scenario[] = [
  sixth('hostileTakeover'),
  sixth('runOnTheBank'),
  sixth('collateral', true),
];

function sixth(story: CampaignMission, harder?: true): Scenario {
  return { ...mission('collateral'), name: `sixth-${story}`, story, ...(harder && { harder }) };
}

/** A state as text, in which the order of what was chosen doesn't count. */
const keyOf = ({ research, buildings, upgrades, boost }: PlayTestState) =>
  JSON.stringify([[...research].sort(), [...buildings].sort(), [...upgrades].sort(), boost]);

/** Every way a visit can go, without winning a mini game. */
function visitsFrom(progress: CampaignProgress): CampaignProgress[] {
  const { research, buildings, upgrades } = offersOf(progress);
  const studied = [progress, ...research.map((id) => withResearch(progress, id))];
  return studied.flatMap((visit) => [
    visit,
    ...buildings.map((id) => withBuilding(visit, id)),
    ...upgrades.map((id) => withUpgrade(visit, id)),
  ]);
}

/**
 * What players can have in a mission, found by playing every campaign up to it with every choice in
 * every visit. It knows nothing about how the dialog finds it.
 */
function playedIn(scenario: Scenario): PlayTestState[] {
  const { story } = scenario;
  const harder = scenario.harder === true;
  const found = new Map<string, PlayTestState>();
  const seen = new Set<string>();
  const waiting: CampaignProgress[] = [NEW_CAMPAIGN];
  for (let progress = waiting.pop(); progress; progress = waiting.pop()) {
    const offered = missionsAfter(progress.statements.map(({ mission }) => mission));
    const visits = visitsFrom(progress);
    if (offered.some((other) => other.mission === story && other.harder === harder)) {
      for (const visit of visits) {
        const games = offersOf(visit).miniGames;
        for (const boost of [null, ...games]) {
          const won = boost ? withMiniGameWon(withMiniGameStarted(visit, boost)) : visit;
          const state = {
            research: [...won.research, ...(won.visit.research ? [won.visit.research] : [])],
            buildings: won.buildings,
            upgrades: won.upgrades,
            boost,
          };
          found.set(keyOf(state), state);
        }
      }
      continue;
    }
    // Some of them can also come later, with more than that: 0.7.0-08.
    if (progress.statements.length + 1 === SIXTH_MISSION) continue;
    for (const visit of visits) {
      for (const { mission } of offered) {
        const won = withMissionWon(visit, mission);
        const next = { ...won, statements: [...won.statements, { mission }] };
        const key = JSON.stringify([
          next.statements,
          [...next.research].sort(),
          next.buildings,
          next.upgrades,
        ]);
        if (seen.has(key)) continue;
        seen.add(key);
        waiting.push(next);
      }
    }
  }
  return [...found.values()];
}

/**
 * Those of what players can have that the dialog is to offer. The bar gives nothing to a mission, so it
 * is left out before mission 6, and its upgrade everywhere.
 */
function possibleIn(scenario: Scenario): PlayTestState[] {
  const isSixth = SIXTH.includes(scenario);
  return playedIn(scenario).filter(
    ({ buildings, upgrades }) =>
      (isSixth || !buildings.includes('bar')) && !upgrades.includes('bar'),
  );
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
    expect(withChoice).toHaveLength(FROM_THIRD.length + 3);
  });
});

describe('what can be chosen for mission 6 (AC-APP-010.7)', () => {
  const scenario = sixth('runOnTheBank');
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
  const all = [...FROM_THIRD.map(mission), ...SIXTH].map((one) => [one.name, one] as const);

  it.each(all)('is possible for %s, and gives exactly what was chosen', (_, scenario) => {
    for (const state of possibleIn(scenario)) {
      const progress = progressWith(scenario, state);
      if (!progress || !isPossible(progress)) throw new Error(JSON.stringify(state));
      const { boost } = state;
      const chosen = [...state.research, ...(boost ? [boostsOf(progress)[boost]] : [])];
      expect([...bonusesOf(progress)].sort()).toEqual(chosen.sort());
      expect([...progress.buildings].sort()).toEqual([...state.buildings].sort());
      expect(progress.upgrades).toEqual(state.upgrades);
    }
  });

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
  const six = sixth('hostileTakeover');

  it('starts with the general research that fits, and no building or boost (AC-APP-010.4)', () => {
    expect(firstStateOf(foundation)).toEqual({ ...NOTHING, research: ['flareProtection'] });
    for (const scenario of [...[...FOURTH, ...FIFTH].map(mission), ...SIXTH]) {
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
