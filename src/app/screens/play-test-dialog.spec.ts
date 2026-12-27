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

describe('how long it takes to work out the dialog for mission 6', () => {
  /** Everything that the dialog asks the rules when it opens. */
  const workOut = () => {
    const state = firstStateOf(SIXTH) as PlayTestState;
    const options = playTestOptionsOf(SIXTH, state);
    withoutPlayTestBuildings(SIXTH, state);
    for (const id of options.buildings) withPlayTestBuilding(SIXTH, state, id);
    for (const id of options.upgrades) withPlayTestUpgrade(SIXTH, state, id);
    for (const id of options.research) withPlayTestResearch(SIXTH, state, id);
  };

  it('tries only a few ways through the campaign, not every order of every visit', () => {
    const times = [1, 2, 3, 4, 5].map(() => {
      const before = performance.now();
      workOut();
      return performance.now() - before;
    });
    // It takes 1 to 2 ms. The limit is loose and the median of a few is taken, so that only a search that has
    // become slow fails it, not a busy machine. It says nothing about the time to draw the dialog.
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(25);
  });
});
