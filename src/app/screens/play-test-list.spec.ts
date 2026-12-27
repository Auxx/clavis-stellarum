import { TestBed } from '@angular/core/testing';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { SCENARIOS } from '../../game/scenarios/scenario';
import { type PlayTest, PlayTestList } from './play-test-list';
import { TEST_MODE } from './test-mode';

describe('TEST_MODE', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it.each([
    ['/', false],
    ['/?debug', false],
    ['/?test', true],
    ['/?debug&test', true],
  ])('of %s is %s (AC-APP-008.1)', (address, expected) => {
    window.history.replaceState(null, '', address);
    expect(TestBed.inject(TEST_MODE)).toBe(expected);
  });
});

describe('PlayTestList', () => {
  it('has every mission and development scenario once, by its name (AC-APP-008.2)', () => {
    const fixture = TestBed.createComponent(PlayTestList);
    const picked: string[] = [];
    fixture.componentInstance.picked.subscribe(({ scenario }) => picked.push(scenario.name));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.list button')];
    for (const button of buttons) {
      button.click();
      fixture.detectChanges();
      root.querySelector<HTMLElement>('[data-testid="choice-confirm"]')?.click();
      fixture.detectChanges();
    }
    expect(picked).toEqual([...Object.keys(SCENARIOS), ...Object.keys(DEV_SCENARIOS)]);
    expect(new Set(picked).size).toBe(picked.length);

    const labels = buttons.map((button) => button.textContent.trim());
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(
      expect.arrayContaining([
        'Practice battle',
        'Arrival fee',
        'The hot edge',
        'The hot edge, harder',
        'Collateral',
        'Collateral, harder',
        'Unit gallery',
      ]),
    );
  });
});

describe('the state of a play test (REQ-APP-010)', () => {
  function open() {
    const fixture = TestBed.createComponent(PlayTestList);
    const picked: PlayTest[] = [];
    fixture.componentInstance.picked.subscribe((one) => picked.push(one));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const press = (id: string) => {
      const button = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      if (!button) throw new Error(`no ${id}`);
      button.click();
      fixture.detectChanges();
    };
    /** The cards that are there, and those of them that are picked. */
    const cards = (selector = 'button') =>
      [...root.querySelectorAll<HTMLElement>(`app-choice-card ${selector}`)].map((card) =>
        card.dataset['testid']?.replace('play-test-', ''),
      );
    const pressed = () => cards('[aria-pressed="true"]');
    const headings = () => [...root.querySelectorAll('h3')].map((one) => one.textContent);
    const dialog = () => root.querySelector('app-play-test-dialog');
    return { root, press, cards, pressed, headings, dialog, picked };
  }

  it('is not asked for where there is nothing to choose (AC-APP-010.1)', () => {
    const { press, dialog, picked } = open();
    const names = [
      'test-mission',
      'arrival-fee',
      'first-instalment',
      ...Object.keys(DEV_SCENARIOS),
    ];
    for (const name of names) {
      press(`play-${name}`);
      expect(dialog()).toBeNull();
    }
    expect(picked.map(({ scenario }) => scenario.name)).toEqual(names);
    // So that a development scenario keeps its own.
    expect(picked.every(({ bonuses }) => bonuses === undefined)).toBe(true);
  });

  it('is only the research in mission 3, which opens with flare protection', () => {
    const { root, press, cards, pressed, headings, picked } = open();
    press('play-foundation');
    expect(picked).toEqual([]);
    expect(root.querySelector('h2#choice-title')?.textContent).toBe('Foundation');
    expect(headings()).toEqual(['Research']);
    expect(cards()).toEqual(['no-research', 'flareProtection', 'strongerWalls']);
    expect(pressed()).toEqual(['flareProtection']);
    press('play-test-strongerWalls');
    expect(pressed()).toEqual(['strongerWalls']);
    press('choice-confirm');
    expect(picked.map(({ bonuses }) => bonuses)).toEqual([['strongerWalls']]);
  });

  it('can be nothing at all, which is not the same as undefined (AC-APP-010.3)', () => {
    const { press, pressed, picked } = open();
    press('play-hotEdge');
    press('play-test-no-research');
    expect(pressed()).toEqual(['no-research', 'no-boost']);
    press('choice-confirm');
    expect(picked.map(({ bonuses }) => bonuses)).toEqual([[]]);
  });

  it('says which hub buildings were chosen for Run on the bank (AC-WAR-003.9)', () => {
    const { press, picked } = open();
    press('play-runOnTheBank');
    press('play-test-clinic');
    press('play-test-market');
    press('choice-confirm');
    press('play-test-mission');
    expect(picked.map(({ hubBuildings }) => hubBuildings)).toEqual([['clinic', 'market'], []]);
  });

  it('offers more with a building, which goes with it', () => {
    const { root, press, cards, pressed, headings } = open();
    press('play-collateral');
    expect(headings()).toEqual(['Finished building', 'Research', 'Boost']);
    expect(pressed()).toEqual(['no-building', 'flareProtection', 'strongerWalls', 'no-boost']);
    expect(cards()).not.toContain('tougherInfantry');
    const card = (id: string) => root.querySelector(`[data-testid="play-test-${id}"]`)?.textContent;
    expect(card('strongerWalls')).toContain('From 300 to 450');
    expect(card('supplyHack')).toContain('Harvesters gather 25% faster.');
    for (const id of ['clinic', 'tougherInfantry', 'implantTuning']) press(`play-test-${id}`);
    expect(pressed()).toEqual([
      'clinic',
      'flareProtection',
      'strongerWalls',
      'tougherInfantry',
      'implantTuning',
    ]);
    press('play-test-market');
    expect(cards()).not.toContain('tougherInfantry');
    expect(pressed()).toEqual(['market', 'flareProtection', 'strongerWalls', 'no-boost']);
    for (const none of ['building', 'research', 'boost']) press(`play-test-no-${none}`);
    expect(pressed()).toEqual(['no-building', 'no-research', 'no-boost']);
  });

  it('opens with what was chosen last for that mission, unless it was cancelled (AC-APP-010.4)', () => {
    const first = open();
    first.press('play-collateral');
    first.press('play-test-workshop');
    first.press('choice-cancel');
    expect(first.dialog()).toBeNull();
    expect(first.picked).toEqual([]);
    first.press('play-collateral');
    expect(first.pressed()).toContain('no-building');
    for (const id of ['workshop', 'gridRerouting']) first.press(`play-test-${id}`);
    first.press('choice-confirm');
    // The list is another one after the mission.
    const second = open();
    second.press('play-collateral');
    expect(second.pressed()).toEqual([
      'workshop',
      'flareProtection',
      'strongerWalls',
      'gridRerouting',
    ]);
    second.press('choice-cancel');
    second.press('play-hotEdgeHarder');
    expect(second.pressed()).toContain('no-building');
  });
});
