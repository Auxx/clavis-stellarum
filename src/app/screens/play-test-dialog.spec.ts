import { TestBed } from '@angular/core/testing';
import {
  firstStateOf,
  type PlayTestState,
  playTestOptionsOf,
  withoutPlayTestBuildings,
  withPlayTestBuilding,
  withPlayTestResearch,
  withPlayTestUpgrade,
} from '../../game/campaign/play-test-state';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { PlayTestDialog } from './play-test-dialog';

const COLLATERAL = SCENARIOS['collateral'] as Scenario;
/** A scenario of its own for a mission of mission 6, as long as those aren't in the game. */
const SIXTH: Scenario = { ...COLLATERAL, name: 'sixth', story: 'runOnTheBank' };
const SEVENTH: Scenario = { ...COLLATERAL, name: 'seventh', story: 'assetRecovery' };
const SEVENTH_DAMAGED: Scenario = {
  ...COLLATERAL,
  name: 'seventh-damaged',
  story: 'runOnTheBank',
  harder: true,
};
const EIGHTH: Scenario = { ...COLLATERAL, name: 'eighth', story: 'bigStrike' };
const NINTH: Scenario = { ...COLLATERAL, name: 'ninth', story: 'shockTreatment' };

function open(scenario: Scenario) {
  const fixture = TestBed.createComponent(PlayTestDialog);
  fixture.componentRef.setInput('scenario', scenario);
  fixture.componentRef.setInput('heading', 'A mission');
  fixture.componentRef.setInput('first', firstStateOf(scenario));
  const confirmed: PlayTestState[] = [];
  fixture.componentInstance.confirmed.subscribe((state) => confirmed.push(state));
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const press = (id: string) => {
    const button = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!button) throw new Error(`no ${id}`);
    button.click();
    fixture.detectChanges();
  };
  const cards = (selector = 'button') =>
    [...root.querySelectorAll<HTMLElement>(`app-choice-card ${selector}`)].map((card) =>
      card.dataset['testid']?.replace('play-test-', ''),
    );
  const pressed = () => cards('[aria-pressed="true"]');
  const headings = () => [...root.querySelectorAll('h3')].map((one) => one.textContent);
  const text = (id: string) => root.querySelector(`[data-testid="play-test-${id}"]`)?.textContent;
  return { press, cards, pressed, headings, text, confirmed };
}

describe('PlayTestDialog for mission 6 (AC-APP-010.7)', () => {
  it('offers the four buildings and the upgrades of three', () => {
    const { cards, headings, text } = open(SIXTH);
    expect(headings()).toEqual(['Finished buildings', 'Research', 'Boost']);
    expect(cards().slice(0, 8)).toEqual([
      'no-building',
      'clinic',
      'workshop',
      'market',
      'bar',
      'upgrade-clinic',
      'upgrade-workshop',
      'upgrade-market',
    ]);
    expect(text('upgrade-clinic')).toContain('Clinic upgrade');
  });

  it('has two buildings picked at once, and takes one away that is pressed again', () => {
    const { press, pressed } = open(SIXTH);
    press('play-test-clinic');
    press('play-test-market');
    expect(pressed()).toEqual(['clinic', 'market', 'flareProtection', 'strongerWalls', 'no-boost']);
    press('play-test-clinic');
    expect(pressed()).toEqual(['market', 'flareProtection', 'strongerWalls', 'no-boost']);
    press('play-test-no-building');
    expect(pressed()).toEqual(['no-building', 'flareProtection', 'strongerWalls', 'no-boost']);
  });

  it('shows the advanced research and the stronger boost of an upgrade', () => {
    const { press, pressed, cards, text, confirmed } = open(SIXTH);
    press('play-test-upgrade-market');
    expect(pressed()).toEqual([
      'market',
      'upgrade-market',
      'flareProtection',
      'strongerWalls',
      'no-boost',
    ]);
    expect(cards()).toContain('betterRefining');
    expect(text('supplyHack')).toContain('Harvesters gather 35% faster.');
    press('play-test-betterRefining');
    press('play-test-supplyHack');
    press('choice-confirm');
    expect(confirmed).toEqual([
      {
        research: ['flareProtection', 'strongerWalls', 'betterRefining'],
        buildings: ['market'],
        upgrades: ['market'],
        boost: 'supplyHack',
      },
    ]);
  });

  it('keeps one building and its heading before mission 6', () => {
    const { headings, cards } = open(COLLATERAL);
    expect(headings()).toEqual(['Finished building', 'Research', 'Boost']);
    expect(cards().slice(0, 4)).toEqual(['no-building', 'clinic', 'workshop', 'market']);
    expect(cards()).not.toContain('bar');
    expect(cards()).not.toContain('upgrade-clinic');
  });
});

describe('PlayTestDialog for missions 7 and 8 (AC-APP-010.8)', () => {
  it.each([
    ['mission 7', SEVENTH],
    ['mission 8', EIGHTH],
    ['the harder Run on the bank', SEVENTH_DAMAGED],
  ])('offers the four buildings and the upgrades of three in %s', (_, scenario) => {
    const { cards, headings } = open(scenario);
    expect(headings()).toEqual(['Finished buildings', 'Research', 'Boost']);
    expect(cards().slice(0, 8)).toEqual([
      'no-building',
      'clinic',
      'workshop',
      'market',
      'bar',
      'upgrade-clinic',
      'upgrade-workshop',
      'upgrade-market',
    ]);
  });

  it('has four builds picked at once in mission 8, and a fifth makes way', () => {
    const { press, pressed, confirmed } = open(EIGHTH);
    for (const id of ['clinic', 'workshop', 'upgrade-clinic', 'upgrade-workshop']) {
      press(`play-test-${id}`);
    }
    expect(pressed().slice(0, 4)).toEqual([
      'clinic',
      'workshop',
      'upgrade-clinic',
      'upgrade-workshop',
    ]);
    press('play-test-market');
    expect(pressed().slice(0, 4)).toEqual(['clinic', 'workshop', 'market', 'upgrade-workshop']);
    press('choice-confirm');
    expect(confirmed[0]?.buildings).toEqual(['clinic', 'workshop', 'market']);
    expect(confirmed[0]?.upgrades).toEqual(['workshop']);
  });

  it('has three builds in mission 7, and the building chosen first makes way for a fourth', () => {
    const { press, pressed } = open(SEVENTH);
    for (const id of ['clinic', 'workshop', 'market']) press(`play-test-${id}`);
    expect(pressed().slice(0, 3)).toEqual(['clinic', 'workshop', 'market']);
    press('play-test-bar');
    expect(pressed().slice(0, 3)).toEqual(['workshop', 'market', 'bar']);
  });

  it('has two builds in the harder Run on the bank, and no research of another building', () => {
    const { press, pressed, cards } = open(SEVENTH_DAMAGED);
    for (const id of ['clinic', 'market']) press(`play-test-${id}`);
    expect(pressed().slice(0, 2)).toEqual(['clinic', 'market']);
    expect(cards()).toContain('tougherInfantry');
    expect(cards()).not.toContain('strongerTurrets');
    press('play-test-workshop');
    expect(pressed().slice(0, 2)).toEqual(['workshop', 'market']);
  });
});

describe('PlayTestDialog for mission 9 (AC-APP-010.9)', () => {
  const builds = ['clinic', 'workshop', 'market', 'bar', 'upgrade-clinic'];

  it('has five builds picked at once, and a sixth makes way', () => {
    const { press, pressed, confirmed } = open(NINTH);
    for (const id of builds) press(`play-test-${id}`);
    expect(pressed().slice(0, 5)).toEqual(builds);
    press('play-test-upgrade-workshop');
    expect(pressed().slice(0, 5)).toEqual([
      'clinic',
      'workshop',
      'market',
      'bar',
      'upgrade-workshop',
    ]);
    press('choice-confirm');
    expect(confirmed[0]?.buildings).toEqual(['clinic', 'workshop', 'market', 'bar']);
    expect(confirmed[0]?.upgrades).toEqual(['workshop']);
  });

  it('has seven research options picked at once', () => {
    const { press, confirmed } = open(NINTH);
    for (const id of builds) press(`play-test-${id}`);
    // The two that need no building are picked from the start.
    for (const id of [
      'tougherInfantry',
      'sharperInfantry',
      'tougherVehicles',
      'fasterTraining',
      'strongerTurrets',
    ]) {
      press(`play-test-${id}`);
    }
    press('choice-confirm');
    expect(confirmed[0]?.research).toHaveLength(7);
  });
});

describe.each([
  ['mission 6', SIXTH],
  ['mission 8', EIGHTH],
  ['mission 9', NINTH],
])('how long it takes to work out the dialog for %s', (_, scenario) => {
  /** Everything that the dialog asks the rules when it opens. */
  const workOut = (state: PlayTestState) => {
    const options = playTestOptionsOf(scenario, state);
    withoutPlayTestBuildings(scenario, state);
    for (const id of options.buildings) withPlayTestBuilding(scenario, state, id);
    for (const id of options.upgrades) withPlayTestUpgrade(scenario, state, id);
    for (const id of options.research) withPlayTestResearch(scenario, state, id);
  };

  it('tries only a few ways through the campaign, not every order of every visit', () => {
    const times = [1, 2, 3, 4, 5].map(() => {
      const before = performance.now();
      workOut(firstStateOf(scenario) as PlayTestState);
      return performance.now() - before;
    });
    // It takes a few milliseconds. The limit is loose and the median of a few is taken, so that only a
    // search that has become slow fails it, not a busy machine. It says nothing about the time to
    // draw the dialog.
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(25);
  });

  it('does so also with as much chosen as there can be', () => {
    let state = firstStateOf(scenario) as PlayTestState;
    for (const id of ['clinic', 'workshop'] as const) {
      state = withPlayTestUpgrade(scenario, state, id);
    }
    // The fifth build of mission 9. There is no room for it before.
    if (scenario === NINTH) {
      for (const id of ['market', 'bar'] as const) {
        state = withPlayTestBuilding(scenario, state, id);
      }
    }
    for (const id of playTestOptionsOf(scenario, state).research) {
      state = withPlayTestResearch(scenario, state, id);
    }
    const times = [1, 2, 3, 4, 5].map(() => {
      const before = performance.now();
      workOut(state);
      return performance.now() - before;
    });
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(50);
  });
});
