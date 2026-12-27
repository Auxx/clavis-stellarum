import { describe, expect, it } from 'vitest';
import { DEV_SCENARIOS } from '../scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../scenarios/scenario';
import {
  firstStateOf,
  type PlayTestState,
  playTestOptionsOf,
  progressWith,
  withPlayTestBoost,
  withPlayTestBuilding,
  withPlayTestResearch,
} from './play-test-state';
import {
  type BasicResearch,
  bonusesOf,
  isPossible,
  MINI_GAMES,
  RESEARCH,
  RESEARCH_BUILDINGS,
} from './visit';

const NOTHING: PlayTestState = { research: [], building: null, boost: null };
const GENERAL: readonly BasicResearch[] = ['flareProtection', 'strongerWalls'];
const ALL_RESEARCH = Object.keys(RESEARCH) as BasicResearch[];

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

/** Every subset of these. */
const subsets = <T>(all: readonly T[]): T[][] =>
  all.reduce<T[][]>((sets, one) => [...sets, ...sets.map((set) => [...set, one])], [[]]);

/** Every state there would be without any rule. */
const EVERY_STATE: readonly PlayTestState[] = subsets(ALL_RESEARCH).flatMap((research) =>
  [null, ...RESEARCH_BUILDINGS].flatMap((building) =>
    [null, ...(Object.keys(MINI_GAMES) as (keyof typeof MINI_GAMES)[])].map((boost) => ({
      research,
      building,
      boost,
    })),
  ),
);

const possibleIn = (scenario: Scenario) =>
  EVERY_STATE.filter((state) => progressWith(scenario, state) !== undefined);

describe('what can be chosen for a play test (AC-APP-010.2)', () => {
  it('is one general research in mission 3', () => {
    const foundation = mission('foundation');
    expect(playTestOptionsOf(foundation, NOTHING)).toEqual({
      research: GENERAL,
      buildings: [],
      boosts: [],
    });
    expect(possibleIn(foundation).map(({ research }) => research)).toEqual([
      [],
      ['flareProtection'],
      ['strongerWalls'],
    ]);
  });

  it.each(FOURTH)('is both of them and the supply hack in %s', (name) => {
    expect(playTestOptionsOf(mission(name), NOTHING)).toEqual({
      research: GENERAL,
      buildings: [],
      boosts: ['supplyHack'],
    });
    // Any of the four sets of research, with and without the boost.
    const possible = possibleIn(mission(name));
    expect(possible).toHaveLength(4 * 2);
    expect(possible).toContainEqual({ research: GENERAL, building: null, boost: 'supplyHack' });
  });

  describe.each(FIFTH)('in %s', (name) => {
    it.each([
      [null, [], ['supplyHack']],
      ['clinic', ['tougherInfantry', 'sharperInfantry'], ['supplyHack', 'implantTuning']],
      ['workshop', ['strongerTurrets', 'productivePlants'], ['supplyHack', 'gridRerouting']],
      ['market', ['largerLoads', 'fasterPumps'], ['supplyHack']],
    ] as const)('is what the building adds: %s', (building, research, boosts) => {
      expect(playTestOptionsOf(mission(name), { ...NOTHING, building })).toEqual({
        research: [...GENERAL, ...research],
        buildings: RESEARCH_BUILDINGS,
        boosts,
      });
    });

    it('is both general ones and only one of the building', () => {
      const possible = possibleIn(mission(name));
      // Any of the general ones, with nothing or one of the two of the building, and a boost.
      expect(possible).toHaveLength(4 * (1 * 2 + 3 * 3 + 3 * 3 + 3 * 2));
      for (const { research } of possible) {
        expect(research.filter((id) => RESEARCH[id] !== null).length).toBeLessThanOrEqual(1);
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
    expect(withChoice).toHaveLength(FROM_THIRD.length);
  });
});

describe('the campaign made of the choice', () => {
  it.each(FROM_THIRD)('is possible for %s, and gives exactly what was chosen', (name) => {
    const scenario = mission(name);
    for (const state of possibleIn(scenario)) {
      const progress = progressWith(scenario, state);
      if (!progress || !isPossible(progress)) throw new Error(JSON.stringify(state));
      const chosen = [...state.research, ...(state.boost ? [state.boost] : [])];
      expect([...bonusesOf(progress)].sort()).toEqual(chosen.sort());
      expect(progress.buildings).toEqual(state.building ? [state.building] : []);
    }
  });
});

describe('choosing for a play test (AC-APP-010.3)', () => {
  const foundation = mission('foundation');
  const collateral = mission('collateral');

  it('starts with the general research that fits, and no building or boost (AC-APP-010.4)', () => {
    expect(firstStateOf(foundation)).toEqual({ ...NOTHING, research: ['flareProtection'] });
    for (const name of [...FOURTH, ...FIFTH]) {
      expect(firstStateOf(mission(name))).toEqual({ ...NOTHING, research: GENERAL });
    }
  });

  it('puts research in the place of what it is not possible with', () => {
    const flares = { ...NOTHING, research: ['flareProtection'] } as const;
    expect(withPlayTestResearch(foundation, flares, 'strongerWalls').research).toEqual([
      'strongerWalls',
    ]);
    const clinic = {
      ...NOTHING,
      building: 'clinic',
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

  it('takes what belongs to a building away with it', () => {
    const clinic = {
      research: [...GENERAL, 'tougherInfantry'],
      building: 'clinic',
      boost: 'implantTuning',
    } as const;
    expect(withPlayTestBuilding(clinic, 'workshop')).toEqual({
      research: GENERAL,
      building: 'workshop',
      boost: null,
    });
    expect(withPlayTestBuilding(clinic, null)).toEqual({ ...NOTHING, research: GENERAL });
    expect(withPlayTestBuilding(clinic, 'clinic')).toEqual(clinic);
  });

  it('keeps a boost that needs no building', () => {
    const state = withPlayTestBoost({ ...NOTHING, building: 'clinic' }, 'supplyHack');
    expect(withPlayTestBuilding(state, 'market').boost).toBe('supplyHack');
    expect(withPlayTestBoost(state, null).boost).toBeNull();
  });

  it.each(FROM_THIRD)('never leads to what is not possible in %s', (name) => {
    const scenario = mission(name);
    const first = firstStateOf(scenario);
    if (!first) throw new Error('nothing to choose');
    const seen = new Set<string>();
    const waiting = [first];
    for (let state = waiting.pop(); state; state = waiting.pop()) {
      const key = JSON.stringify({ ...state, research: [...state.research].sort() });
      if (seen.has(key)) continue;
      seen.add(key);
      if (!progressWith(scenario, state)) expect(state).toBe('possible');
      const now = state;
      const options = playTestOptionsOf(scenario, now);
      waiting.push(
        ...options.research.map((id) => withPlayTestResearch(scenario, now, id)),
        ...[null, ...options.buildings].map((id) => withPlayTestBuilding(now, id)),
        ...[null, ...options.boosts].map((id) => withPlayTestBoost(now, id)),
      );
    }
    // And everything possible can be reached.
    expect(seen.size).toBe(possibleIn(scenario).length);
  });
});
